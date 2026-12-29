# Millimeterarbeit

Ein 3D-Einparkspiel in Third Person: Du steuerst einen Mann im roten Cabrio und parkst in immer engere Lücken ein, ohne etwas zu berühren. Es gibt 10 Level und in jedem Level 3 Leben.

## Starten

`index.html` im Browser öffnen. Es ist keine Installation nötig. Ohne Internet läuft das Spiel mit einer Ersatzschrift.

## Steuerung

| Taste | Funktion |
|---|---|
| W/S oder ↑/↓ | vor und zurück |
| A/D oder ←/→ | lenken |
| Leertaste | bremsen |
| C | Kamera wechseln |
| M | Ton an oder aus |
| Esc oder P | Pause |

Auf Touch-Geräten erscheinen ein Lenkrad und zwei Pedale.

## Level

1. Supermarkt
2. Um die Ecke
3. Schräg geparkt
4. Rückwärts rein
5. Längs am Straßenrand
6. Baustelle
7. Parkhaus
8. Containerhafen
9. Feierabendverkehr
10. Hinterhof bei Nacht

## Dateien

| Datei | Inhalt |
|---|---|
| `sim.js` | Fahrphysik, Kollision und Level-Daten |
| `models.js` | 3D-Modelle: Autos, Fahrer, Hindernisse, Gebäude |
| `game.js` | Spielablauf, Kamera, Eingabe, Klang |
| `index.html`, `game.css` | Oberfläche |
| `three.min.js` | [Three.js](https://threejs.org) 0.159.0, MIT-Lizenz (`three.LICENSE.txt`) |
