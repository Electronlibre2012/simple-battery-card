# Simple Battery Card

Carte Lovelace légère pour batteries (Zendure SolarFlow / Hyper / Hub, ou n'importe
quelle paire « niveau + puissance »), **fork allégé** de
[zendure-dashboard-card](https://github.com/zarzak12/zendure-dashboard-card) v1.5.3
(auteur : zarzak12, licence MIT conservée).

## Aperçu

Trois batteries alignées, telle qu'affichée dans Home Assistant :

![Three batteries side by side](example-dashboard-3battery.png)

[![Open your Home Assistant instance and open a repository inside the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=Electronlibre2012&repository=simple-battery-card&category=plugin)

## Pourquoi ce fork

La carte amont met le nom et la pastille d'état (« Veille », « Charge »…) sur la même
ligne : sur une carte étroite, la pastille écrase le nom, qui est tronqué en
« Hua… ». Les contournements en `card_mod` (`overflow: visible`) cassaient de plus
l'arrondi du réservoir vert.

Ici le correctif est **dans la carte**, plus besoin de `card_mod` :

- l'en-tête est en colonne : **nom complet**, puis **pastille d'état en dessous** ;
- le réservoir animé garde ses coins arrondis (`.v-cell` conserve `overflow: hidden`) ;
- mise en page verticale centrée : **réservoir**, puis **%**, puis **puissance entrante /
  sortante** avec flèche, le tout dans un **cadre vert** autour de la carte ;
- le réservoir et les textes se dimensionnent en **fonction de la largeur de la carte**
  (container queries, unités `cqw`), pas de la largeur de l'écran : trois cartes tiennent
  côte à côte sur un téléphone sans rien couper.

Tout ce qui n'était pas utilisé a été retiré : contrôles, stats, économies, packs,
flux manuel, balance d'énergie.

## Installation

### Manuel

1. Copier [`dist/simple-battery-card.js`](dist/simple-battery-card.js) dans
   `<config>/www/community/simple-battery-card/simple-battery-card.js`.
2. Ajouter une ressource Lovelace :
   - URL locale : `/local/community/simple-battery-card/simple-battery-card.js`
   - Type de ressource : **Module JS**.

### Marketplace (dépôt personnalisé)

Depuis Home Assistant 2026.11, HACS est intégré au cœur sous le nom de **Marketplace**.

1. Créer une **release** GitHub dont l'asset est un ZIP nommé d'après le dépôt
   (`simple-battery-card.zip`), contenant `simple-battery-card.js` à la racine.
2. **Paramètres → Marketplace → Dépôts personnalisés → Ajouter** :
   `Electronlibre2012/simple-battery-card`, catégorie **Cartes de tableau de bord**
   (un lien vers le compte GitHub est demandé pour un dépôt personnalisé).
3. Installer **Simple Battery Card**, puis redémarrer Home Assistant.

> Sur une version antérieure à 2026.11, la même manœuvre passe par
> **HACS → Dépôts personnalisés**, catégorie **Frontend**.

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

### Toujours afficher la puissance qui rentre et qui sort

Par défaut, la ligne de puissance est masquée sous le seuil de veille
(`flow_threshold`, 10 W) : au repos, seule la pastille « Veille » reste visible.
Pour afficher en permanence ce qui entre et ce qui sort, comme le ferait une carte
markdown maison :

```yaml
type: custom:simple-battery-card
name: Huawei
soc_entity: sensor.battery_state_of_capacity
charge_entity: sensor.battery_charge_discharge_power
invert_battery: true
flow_threshold: 0        # puissance affichée même au repos
power_label: "IN/OUT"    # libellé figé (sinon ENTRÉE / SORTIE selon la langue)
```

### Espacer les cadres dans une pile horizontale

`custom:vertical-stack-in-card` colle les cartes entre elles. Le liseré de la carte
étant dessiné sur l'hôte, l'espace se reprend à ce niveau :

```yaml
type: custom:vertical-stack-in-card
title: Batteries
horizontal: true
cards:
  - type: custom:simple-battery-card
    name: Huawei
    soc_entity: sensor.battery_state_of_capacity
    charge_entity: sensor.battery_charge_discharge_power
    invert_battery: true
    card_mod:
      style: |
        :host { margin: 2px !important; }    # 4 px entre deux cadres voisins
```

Un exemple complet à trois batteries côte à côte est fourni dans
[`example-dashboard-3battery.yaml`](example-dashboard-3battery.yaml).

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
| `flow_threshold` | `10` | Puissance (W) sous laquelle l'état reste « Veille » **et la ligne de puissance est masquée** (`0` = toujours affichée) |
| `compact` | `false` | Enlève le graphe et réduit le padding |

Couleurs personnalisables via les variables CSS du thème :
`--zendure-battery-color` (réservoir et liseré de carte), `--zendure-home-color`,
`--ha-card-border-radius`.

## Test local

`test/index.html` charge la carte avec un faux `hass` (une batterie, historique simulé)
pour vérifier le rendu hors Home Assistant. Ouvrir directement le fichier dans un
navigateur, ou `test/index.selfcontained.html` si le script inline est préféré.

## Licence

MIT — voir [`LICENSE`](LICENSE). Merci à zarzak12 pour la carte d'origine.
