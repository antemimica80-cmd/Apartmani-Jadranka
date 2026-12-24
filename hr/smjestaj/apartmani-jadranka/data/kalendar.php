<?php
// Zauzeti datumi apartmana: kalendar.php?apartman=stan (ili istok).
// Čita ih s grane "kalendar" repozitorija Apartmani-Jadranka, koju jednom dnevno puni
// "Sync Airbnb Calendars". Zato novi datumi ne traže novu objavu cijele stranice.
// Odgovor se pamti pola sata. Ako GitHub ne odgovori, vrijedi zadnji poznati popis.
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
    $moguci = array_filter([
        popis(@file_get_contents(IZVOR . $datoteka, false, $veza)),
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
