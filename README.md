# Simple Battery Card

Carte Lovelace légère pour batteries (Zendure SolarFlow / Hyper / Hub, ou n'importe
quelle paire « niveau + puissance »), **fork allégé** de
[zendure-dashboard-card](https://github.com/zarzak12/zendure-dashboard-card) v1.5.3
(auteur : zarzak12, licence MIT conservée).

## Pourquoi ce fork

La carte amont met le nom et la pastille d'état (« Veille », « Charge »…) sur la même
ligne : sur une carte étroite, la pastille écrase le nom, qui est tronqué en
« Hua… ». Les contournements en `card_mod` (`overflow: visible`) cassaient de plus
l'arrondi du réservoir vert.

Ici le correctif est **dans la carte**, plus besoin de `card_mod` :

- l'en-tête est en colonne : **nom complet**, puis **pastille d'état en dessous** ;
- le réservoir animé garde ses coins arrondis (`.v-cell` conserve `overflow: hidden`) ;
- points de rupture CSS à 480 px et 340 px : le réservoir et le % se réduisent, puis
  s'empilent au-dessus des valeurs sous 340 px.

Tout ce qui n'était pas utilisé a été retiré : contrôles, stats, économies, packs,
flux manuel, balance d'énergie.

## Installation

### Manuel

1. Copier [`dist/simple-battery-card.js`](dist/simple-battery-card.js) dans
   `<config>/www/community/simple-battery-card/simple-battery-card.js`.
2. Ajouter une ressource Lovelace :
   - URL locale : `/local/community/simple-battery-card/simple-battery-card.js`
   - Type de ressource : **Module JS**.

### HACS (dépôt personnalisé)

1. Créer un dépôt GitHub nommé `simple-battery-card` et y pousser ce dossier.
2. Créer une release dont l'asset est `dist/simple-battery-card.js`.
3. Dans HACS → Custom repositories → ajouter le dépôt, catégorie **Frontend**.

## Utilisation

Une carte par batterie, la plus simple possible :

```yaml
type: custom:simple-battery-card
name: Huawei
soc_entity: sensor.battery_state_of_capacity
charge_entity: sensor.battery_charge_discharge_power
invert_battery: true
```

Besoin d'aligner plusieurs batteries ? Une grille native suffit, et elle se replie
toute seule en une colonne sur mobile :

```yaml
type: grid
style:
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr))
square: false
cards:
  - type: custom:simple-battery-card
    name: Huawei
    soc_entity: sensor.battery_state_of_capacity
    charge_entity: sensor.battery_charge_discharge_power
    invert_battery: true
```

> Les piles `custom:vertical-stack-in-card` avec `horizontal: true` ne se replient
> pas sur mobile : c'est précisément ce que la grille ci-dessus remplace.

## Options

| Option | Défaut | Description |
| --- | --- | --- |
| `name` | nom de l'entité SoC | Titre affiché en haut de carte |
| `soc_entity` | — (**requis**) | Capteur de niveau de batterie en % |
| `charge_entity` | `""` | Puissance entrante (W) |
| `discharge_entity` | `""` | Puissance sortante (W), si séparée |
| `invert_battery` | `false` | Inverse le signe de `charge_entity` (charge négative côté capteur) |
| `power_label` | `IN` / `OUT` | Libellé de la ligne de puissance (`ENTRÉE` / `SORTIE` en français) |
| `show_history` | `true` | Graphe de niveau sur `history_hours` heures |
| `history_hours` | `24` | Fenêtre du graphe |
| `show_alerts` | `true` | Alertes sous la batterie (hors ligne, défaut, température, batterie faible), ajustées à la largeur du texte |
| `connectivity_entity` | `""` | Binaire de connectivité de l'appareil |
| `temp_entity` | `""` | Température (°C) |
| `fault_entity` | `""` | Capteur de défaut |
| `alert_temp_max` | `50` | Seuil d'alerte température élevée |
| `low_soc` | `15` | Seuil « batterie faible » (couleur + alerte) |
| `flow_threshold` | `10` | Puissance (W) sous laquelle l'état reste « Veille » |
| `compact` | `false` | Enlève le graphe et réduit le padding |

Couleurs personnalisables via les variables CSS du thème :
`--zendure-battery-color`, `--zendure-home-color`, `--ha-card-border-radius`.

## Test local

`test/index.html` charge la carte avec un faux `hass` (3 batteries, historique simulé)
pour vérifier le rendu hors Home Assistant. Ouvrir directement le fichier dans un
navigateur, ou `test/index.selfcontained.html` si le script inline est préféré.

## Licence

MIT — voir [`LICENSE`](LICENSE). Merci à zarzak12 pour la carte d'origine.
