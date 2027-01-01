<?php
// Zauzeti datumi apartmana: kalendar.php?apartman=stan (ili istok).
// Čita ih izravno s Airbnba ako na poslužitelju, u mapi iznad public_html, postoji
// datoteka airbnb-kalendar.txt s recima "stan=<iCal adresa>" i "istok=<iCal adresa>".
// Te su adrese privatne: ne smiju u repozitorij ni u public_html.
// Inače, ili ako Airbnb ne odgovori, čita granu "kalendar" repozitorija Apartmani-Jadranka,
// koju povremeno puni "Sync Airbnb Calendars". Novi datumi ne traže objavu stranice.
// Odgovor se pamti pola sata. Ako ništa ne odgovori, vrijedi zadnji poznati popis.
const IZVOR = 'https://raw.githubusercontent.com/antemimica80-cmd/Apartmani-Jadranka/kalendar/';
const TRAJANJE = 1800;

/** Vraća popis samo ako je ispravan, inače null. */
function popis($json): ?array {
    $p = is_string($json) ? json_decode($json, true) : null;
    if (!is_array($p) || !is_array($p['blocked'] ?? null) || !is_string($p['lastUpdated'] ?? null)) return null;
    if (strtotime($p['lastUpdated']) === false) return null;
    foreach ($p['blocked'] as $d) {
        if (!is_string($d) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $d)) return null;
    }
    return ['blocked' => array_values($p['blocked']), 'lastUpdated' => $p['lastUpdated']];
}

/** iCal adresa apartmana iz datoteke izvan javne mape, ili null. */
function adresa(string $apartman): ?string {
    $reci = @file(dirname($_SERVER['DOCUMENT_ROOT'] ?? '') . '/airbnb-kalendar.txt', FILE_IGNORE_NEW_LINES);
    foreach ($reci ?: [] as $redak) {
        if (preg_match('~^\W*' . $apartman . '\s*=\s*(https://(?:www\.)?airbnb\.[a-z.]+/\S+)\s*$~i', $redak, $m)) return $m[1];
    }
    return null;
}

/** Pretvara Airbnbov iCal u popis zauzetih noći (dan odlaska je slobodan), ili null ako nije cjelovit. */
function izIcala($ical): ?array {
    if (!is_string($ical) || !str_contains($ical, 'BEGIN:VCALENDAR') || !str_contains($ical, 'END:VCALENDAR')) return null;
    $ical = preg_replace('/\r?\n[ \t]/', '', $ical);
    preg_match_all('/BEGIN:VEVENT(.*?)END:VEVENT/s', $ical, $dogadaji);
    $dani = [];
    foreach ($dogadaji[1] as $d) {
        if (!preg_match('/^DTSTART[^:\r\n]*:(\d{8})/m', $d, $od) || !preg_match('/^DTEND[^:\r\n]*:(\d{8})/m', $d, $do)) return null;
        $utc = new DateTimeZone('UTC');
        $dan = DateTimeImmutable::createFromFormat('!Ymd', $od[1], $utc);
        $kraj = DateTimeImmutable::createFromFormat('!Ymd', $do[1], $utc);
        for ($i = 0; $dan < $kraj && $i < 1000; $i++, $dan = $dan->modify('+1 day')) $dani[$dan->format('Y-m-d')] = true;
    }
    ksort($dani);
    return ['blocked' => array_keys($dani), 'lastUpdated' => gmdate('Y-m-d\TH:i:s\Z')];
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

$apartman = $_GET['apartman'] ?? '';
if (!in_array($apartman, ['stan', 'istok'], true)) {
    http_response_code(404);
    exit('{}');
}

$datoteka = "availability-$apartman.json";
$spremljeno = sys_get_temp_dir() . "/mimice-hr-$datoteka";
$popis = popis(@file_get_contents($spremljeno));

if (!$popis || time() - (int) @filemtime($spremljeno) > TRAJANJE) {
    $veza = stream_context_create(['http' => ['timeout' => 4, 'user_agent' => 'mimice.hr']]);
    $airbnb = adresa($apartman);
    $svjeze = $airbnb ? izIcala(@file_get_contents($airbnb, false, $veza)) : null;
    $moguci = array_filter([
        $svjeze ?? popis(@file_get_contents(IZVOR . $datoteka, false, $veza)),
        $popis,
        popis(@file_get_contents(__DIR__ . "/$datoteka")),
    ]);
    usort($moguci, fn($a, $b) => strtotime($b['lastUpdated']) <=> strtotime($a['lastUpdated']));
    $popis = $moguci[0] ?? null;
    if ($popis) {
        $privremeno = $spremljeno . '.' . getmypid();
        if (@file_put_contents($privremeno, json_encode($popis)) !== false) @rename($privremeno, $spremljeno);
    }
}

if (!$popis) {
    http_response_code(503);
    exit('{}');
}
echo json_encode($popis);
