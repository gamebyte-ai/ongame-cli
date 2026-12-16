# Blok Eşle: game design

Every number has a label:
- `[S]` means it is taken from the shipped game's code or level notes.
- `[C]` means this concept adds it.
- `[K]` means it comes from a studio skill.

The UI language is Turkish.

## Core loop

1. A 3D object (a house, a mug, a burger...) is made of blocks. A block is 3-6 face-connected cubes of one colour `[S]`.
2. The player taps a block. It can come out only if it slides straight out without hitting another block.
   The 5 directions are left, right, forward, back and up `[S]`.
3. A free block flies to an open slot of its colour.
   With no matching open slot, it goes to the waiting tray "BEKLEME" `[S]`.
4. A slot that holds 3 blocks clears. The next colour in the level's queue moves into it.
   That colour never matches another open slot `[S]`.
   Waiting blocks of that colour fly up into the slot.
5. Win: every block is cleared. Loss: the waiting tray is full once every move has settled `[S]`.

Fun moment `[C]` (design aim, not measured): a deep tap frees a hidden block whose colour matches an open slot. The slot clears and the waiting tray empties in one chain.

## Numbers

| what | value | label |
|---|---|---|
| colour slots | 4 | `[S]` |
| places per slot | 3 | `[S]` |
| slots open at level start | 2 (slots 1-2) | `[S]` |
| price to open slot 3 or 4, for this level | 150 coins each | `[S]` |
| waiting tray places | 5 | `[S]` |
| tray warning | panel and counter turn red at 4 of 5 | `[S]` |
| free "Devam Et" per level | 1; puts the waiting blocks back on the object | `[S]` |
| starting coins | 300 | `[S]` |
| coins per win | +100 | `[S]` |
| x2 coins ad on the win card | from level 11 only | `[K]` game-services, Cube Land rules |
| rewarded ad for the continue | from level 1 | `[K]` |
| interstitial | from level 20, at most 1 per 90 s, none in the first 30 s | `[K]` |
| lives | none | `[S]` |

## Timings (seconds)

| motion | duration | label |
|---|---|---|
| block flight to slot or tray | 0.34 | `[S]` `T_FLY` |
| slot clear | 0.42 | `[S]` `T_CLEAR` |
| new colour enters a slot | 0.30 | `[S]` `T_ENTER` |
| tray shift after a block leaves | 0.18 | `[S]` `T_SHIFT` |
| blocked-block nudge | 0.16 | `[S]` `T_SLIDE` |

## Levels

10 levels ship `[S]`. The order and sizes are fixed:

| L | object | blocks | colours | tier |
|---|---|---|---|---|
| 1 | Ev | 108 | 8 | tutorial |
| 2 | Kupa | 78 | 7 | easy |
| 3 | Hamburger | 99 | 8 | normal |
| 4 | Saksı Çiçeği | 75 | 8 | normal |
| 5 | Doğum Günü Pastası | 138 | 7 | breather |
| 6 | Masa Lambası | 105 | 10 | normal |
| 7 | Araba | 138 | 7 | easy |
| 8 | Çaydanlık | 93 | 7 | normal |
| 9 | Dondurma | 102 | 7 | breather |
| 10 | Televizyon | 147 | 9 | hard |

Both builds must load the same level data: voxel pictures, block cut, seeds and slot colour order.
Export it once from the shipped game as JSON. Never regenerate it per build.
Level 1 shows the studio tutorial finger on the first free block `[K]` studio-effects.

## Block colours

12 colours `[S]`. Fill / dark side / light top:

| key | name | fill | dark | light |
|---|---|---|---|---|
| R | Kırmızı | `#e94a43` | `#a92b28` | `#ff8a80` |
| O | Turuncu | `#ff9326` | `#c4630b` | `#ffc07a` |
| Y | Sarı | `#ffd43b` | `#c79a09` | `#fff09a` |
| G | Yeşil | `#43c35a` | `#22843a` | `#93e79e` |
| C | Açık Mavi | `#5ccdf5` | `#2a92ba` | `#b2ecff` |
| B | Mavi | `#3466e0` | `#1d3f9c` | `#7d9ef5` |
| P | Mor | `#9a5ae0` | `#6233a3` | `#cda6f7` |
| K | Pembe | `#ff80bd` | `#d2448a` | `#ffc2df` |
| N | Kahverengi | `#9a6233` | `#683d18` | `#c9935f` |
| W | Beyaz | `#f8f6ef` | `#b9b5a7` | `#ffffff` |
| A | Gri | `#9ea7b6` | `#67707f` | `#d3d9e2` |
| D | Lacivert | `#3c4258` | `#1f2333` | `#6c7390` |

## Screens and states

`Splash → Lobby → Play → (Win end card | Fail card) → Play (next level or retry) | Lobby`

| state | text on screen (Turkish) | buttons |
|---|---|---|
| Splash `[C]` | "Yükleniyor..." | none |
| Lobby `[C]` | "BÖLÜM N", "<object> · <blocks> blok", coin pill | "OYNA"; bottom bar: shop, home, settings |
| Play `[S]` | "Bölüm N • <object>", progress "x/total", "BEKLEME n/5" | pause, coin pill, locked slot "150" |
| Win `[K]` | "Bölüm N" / "Tamamlandı!", "+100" | "Devam"; from L11 also "Reklam izle: x2" |
| Fail `[S]` | "BEKLEME DOLDU!", "Blokları geri koy, devam et" | "Ücretsiz Devam Et" (once), "Yeniden Dene", close X |

The shop is fake. It lists coin packs with fake prices and grants coins on tap.
No real payment, no real ad network.
