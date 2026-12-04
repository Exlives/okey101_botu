# Altınstar 101 Okey — protokol notları

İnceleme tarihi: 2026-12-05 (misafir hesapla bir masada canlı yakalandı).

## Bağlantılar
- Sayfa: `https://www.altinstar.com/play/` → oyun iframe'de: `https://cdn-play.altinstar.com/`
- Lobi WebSocket: `wss://lobby-575.altinstar.com/game/binws` (sayı değişebilir)
- Masaya oturunca lobi `connectToGameserver` gönderir → oyun WebSocket'i: `wss://okey101-873.altinstar.com/`
- Masa PIXI/WebGL canvas ile çiziliyor → DOM'dan taş okunamaz. Veriyi WebSocket'ten alıyoruz.

## İkili kodlama (big-endian)
Her değer `0x87` + tür baytıyla başlar:

| Tür | Anlamı | Gövde |
|---|---|---|
| `00` | null | — |
| `05` | int32 | 4 bayt |
| `06` | dizi | u16 eleman sayısı + elemanlar |
| `07` | map | u16 çift sayısı + (anahtar, değer)... |
| `08` | küçük int | 1 bayt |
| `09` | string | u32 uzunluk + UTF-8 |
| `0a` | bool | 1 bayt |
| `0c` | tipli nesne | u16 ad uzunluğu + ad + u32 gövde uzunluğu + gövde |

Mesaj zarfı: `[08 03, null, [ "komutAdı", argüman ]]` → yani `dizi(3)` içinde 3. eleman `dizi(2)` = (komut adı, veri).
Not: tarayıcıda gelen `data` base64 metin olarak geliyor (atob ile çözülüyor).

## altinstar.TileDesc (taş)
Gövde: `u32 id` + `u8 tür` + ...
- tür `00` (normal): `u32 2` + `[renk, sayı]` (2 bayt)
- tür `01` (**gerçek okey / joker**): `u32 0` — değeri gizli, her taşın yerine geçer

Renk: **0 = siyah, 1 = kırmızı, 2 = mavi, 3 = sarı**. Sayı 1–13.
Okey = gösterge + 1, aynı renk (13'ten sonra 1).
Sahte okey, okeyin renk/sayısıyla **normal taş** olarak gelir (o değerde düz taş).
Doğrulama: oyun, elde 13–13–(tür 01) perine 39 puan verdi (ekran görüntüsü, 2026-12-05).

## Önemli komutlar
| Komut | Veri |
|---|---|
| `setTiles` | elimdeki taşlar, dizi(TileDesc) — ıstakadaki sırayla |
| `setFirstTile` | gösterge taşı |
| `setDiscardedTile` | `{player, tile}` — tile null = temizlendi |
| `setCurrentRound` | `{number, turnOrder:[...]}` |
| `setCurrentPlayer` | `{player, turn, tour}` |
| `setTurnPhase` | `{phase: TAKE \| LAY \| DISCARD}` |
| `setTookDiscardedTile` | `true/false` — sıradaki oyuncu yerden aldı mı |
| `setCanUndoMutation` | `{canUndoOne, canUndoAll, encourageUndoAll}` |
| `setStackSize` | ortada kalan taş sayısı |
| `setTableSets` | dizi(`altinstar.TableSetDesc`) — masaya açılmış perler (yapısı aşağıda) |
| `setOpenAmount` | `{normalScore: 101, sameScore: 5}` (seri / çift açma eşiği) |
| `setPlayerOpenState` | `{player, openState: not-opened ...}` |
| `setActionHints` | JSON metin, `{"forRackTiles":{}}` |
| `roundBegin` / `roundEnd` | el başı / sonu |
| `setPlayerData` | `{player, data: altinstar.RoomPlayerData}` — koltuktaki oyuncunun bilgisi (ad) |

## Tipli nesnelerin gövdeleri (oyunun kendi okuyucusundan)

Kaynak: `cdn-play.altinstar.com/assets/dashboard-app-*.js` içindeki `unserialize` fonksiyonları.
Gövde içi okuma ilkelleri: `readInt` = i32, `readShort` = i16, `readString` = i32 uzunluk + UTF-8 (−1 = null),
`readList` = i16 sayı (−1 = null) + o kadar ANY değeri, `readKnownObject` = i32 uzunluk (−1 = null) + gövde.

| Tür | Gövde |
|---|---|
| `altinstar.TileDesc` | `readInt id`, `readBoolean joker`, `readKnownObject(joker ? JokerTile : NormalTile)` |
| `altinstar.NormalTile` | `readByte renk`, `readByte sayı` |
| `altinstar.JokerTile` | boş — **gerçek okey** (getValue = "joker") |
| `altinstar.OkeyActionHints` | `u32 uzunluk + JSON`: `{forRackTiles: {taşId: [["AddToTableSet", {target, position: "Head"/"Tail"}], ["ReplaceJoker", {targetSet, joker}]]}}` — elimdeki hangi taşın masadaki hangi pere işlenebileceği (sunucunun kendi hesabı; işlek taş tespiti için kullanılıyor) |
| `altinstar.RoomPlayerData` | `readLong id`, `readInt points`, `readString name`, `readString activeAvatar`, `readString membership`, `readString accessLevel`, `readBoolean chatEnabled`, `readInt level`, `readBoolean isFriend`, `readBoolean inJackpot`, `readString status`, `readBoolean needsToReady` |
| `altinstar.TableSetDesc` | `readInt id`, `readString state`, `readList tiles`, `readList originalValue`, `readInt creator` (açan koltuk) |

Tam tür tablosu: 0 null, 1 long, 2 float, 3 double, 4 bytes, 5 int, 6 list, 7 map, 8 byte, 9 string, 10 bool, 11 uuid, 12 object, 13 date.

Oyuncu numaraları masadaki koltuk; benim numaram `setDiscardedTile` sırası + `turnOrder`'dan çıkarılır (örnekte turnOrder `[0,2,1,3]`, ben 2).
