# Millimeterarbeit

Ein 3D-Einparkspiel in Third Person: Du steuerst einen Mann im roten Cabrio und parkst in immer engere Lücken ein, ohne etwas zu berühren. Es gibt 40 Level und in jedem Level 3 Leben. Ab Level 11 wird jede Strecke länger, von rund 55 bis über 230 Meter.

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
11. Wochenmarkt (56 m)
12. Bauernhof (64 m)
13. Garagenhof (66 m)
14. Tiefgarage (71 m)
15. Skigebiet (78 m)
16. Fähranleger (86 m)
17. Gartenstadt (92 m)
18. Frachtzentrum (101 m)
19. Autofabrik (107 m)
20. Parkhaus, Etage 3 (111 m)
21. Nebelbank (113 m)
22. Weihnachtsmarkt (114 m)
23. Terminal West (129 m)
24. Steinbruch (135 m)
25. Campingplatz (140 m)
26. Hochregallager (141 m)
27. Altstadtgassen (142 m)
28. Bergpass (145 m)
29. Großmarkt um vier (154 m)
30. Autokino (159 m)
31. Wüstenrallye (167 m)
32. Tiefgarage, Ebene 4 (172 m)
33. Nebelhafen (176 m)
34. Winterdienst (185 m)
35. Terminal Ost (192 m)
36. Großbaustelle (197 m)
37. Silvesternacht (198 m)
38. Schmugglerbucht (207 m)
39. Maislabyrinth (211 m)
40. Meisterprüfung (236 m)

## Dateien

| Datei | Inhalt |
|---|---|
| `sim.js` | Fahrphysik, Kollision und Level 1 bis 10 |
| `levels.js` | Strecken-Baukasten und Level 11 bis 40 |
| `models.js` | 3D-Modelle: Autos, Fahrer, Hindernisse, Gebäude |
| `game.js` | Spielablauf, Kamera, Eingabe, Klang |
| `index.html`, `game.css` | Oberfläche |
| `three.min.js` | [Three.js](https://threejs.org) 0.159.0, MIT-Lizenz (`three.LICENSE.txt`) |
