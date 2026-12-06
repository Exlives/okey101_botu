# Okey Asistan

Altınstar'daki 101 Okey masasını izleyen Chrome/Edge uzantısı. Yan panelde canlı olarak şunları gösteriyor:

- **öneri:** hangi taşı atman gerektiği (bitmiş seri perlerindeki ve çiftlerindeki taşlar önerilmez; bütün taşların perdeyse en az zarar vereni seçer) (ve 3 alternatif), sıra sendeyken yerden mi alman yoksa ortadan mı çekmen gerektiği
- **işlek taş uyarısı:** masadaki perlere işlenebilen (atınca ceza yediren) taşlar kırmızı uyarıyla gösterilir, asla önerilmez
- **oyunun üstünde işaret:** işlek taşlar oyundaki ıstakanda kırmızı çerçeve ve "İŞLEK" etiketiyle, sıra sendeyken atman önerilen taş yeşil çerçeve ve "AT" etiketiyle işaretlenir. Sıra sana gelip taş çekeceğin zaman ortadaki deste sarı **BURADAN ÇEK**, yerden alman gerekiyorsa önceki oyuncunun attığı taş mavi **YERDEN AL** çerçevesiyle işaretlenir. Paneldeki **Oyunda** düğmesiyle açıp kapatabilirsin. İşaretler panel açıkken güncellenir, paneli kapatınca birkaç saniye içinde kaybolur.
- **Panel düzeni:** koyu tema. Üstte sabit başlık (bağlantı, Oyunda düğmesi, ⌨ kısayollar, ⟳ yenile). İlk kart **masa haritası**: rakipler gerçek yerlerinde (sonraki sağda, önceki solda, karşıdaki üstte), açıp açmadığı, kaç taşı kaldığı ve son attığı taş; sırası gelen yeşil, bitişe yakın olan kırmızı yanar; ortada gösterge, ortadaki taş sayısı ve okey. Altında **hamle kartı**: Çek → Aç/İşle → At adımları, atılacak/çekilecek taş ve sebebi, üç kısa bilgi (sonrakine yarama, oyunda kalan, açılış/bitiş) ve **Aç ve işle (Enter)** / **At (Space)** butonları. Altında **Istakan** kartı, sonra üç **halka gösterge**: bu el bitirme %, maç sonu 1. olma % (2. ve üstündeysen 2. olma % da) ve çekişte işe yarar taş %. **Istakan** kartı ıstakayı oyundaki gibi iki sıra gösterir: perlerin altında çizgi (seri yeşil, çift sarı, yarım per kesik), seri perin puanı altında, atılacak taş yukarı kalkık "AT", işlek taş kırmızı çerçeveli, boş taşlar sağda. Otomatik / Seri / Çift seçicisi ve Oto. düzenle anahtarı burada. Seri puanı, çift sayısı ve yarım per göstergesi en üstteki sabit başlığın altında hep görünür. Uyarılar sadece varsa çıkar. En altta sekmeler: Gelirse, Yarım perler, Perler, Kalan taşlar, Rakipler, Masa.
- **Kısayollar:** panelin üstündeki ⌨ simgesiyle açılan **Kısayollar** menüsünden her tuş ayrı açılıp kapanır (hepsi varsayılan açık). **Space:** sıra sende ve taş çekeceğin zaman önerilen yerden çeker (yerden ya da ortadan), çektikten sonra tekrar basınca AT yazan taşı atar; bitebiliyorsan ve perlerin henüz masada değilse atmaz (önce Enter). Son elde okey elindeyse ve bir pere girip masaya inebiliyorsa Space taş atmaz, panel "önce okeyli peri yere indir" der; Enter ile indirdikten sonra Space atar. Aynı şekilde son elde henüz açmadıysan ve elin açılıyorsa Space atmaz, panel "önce aç, sonra at" der. **Enter:** panel o an Aç / İşle butonu gösteriyorsa onun yaptığını yapar. **Shift** (tek başına basıp bırak): ıstakayı düzenler; art arda basışta normal → seriler önce → çiftler önce (8 sn basmazsan başa döner). Bir el: Space çek → Enter aç ve işle → Space at. Oyunun kendi fonksiyonlarını kullanır, sadece tuşa bastığında çalışır; sohbete yazarken, panel kapalıyken ya da sıra sende değilken hiçbir şey yapmaz. Panele tıkladıktan sonra da çalışır (panelde basılan tuş oyuna iletilir).
- **Sıra sende bildirimi:** başka sekmedeyken, başka penceredeyken ya da tarayıcı arkadayken sıra sana gelirse masaüstü bildirimi çıkar. Oyun sekmesine dönünce, sıra geçince ya da bildirime tıklayınca (oyuna götürür) kalkar. Kısayollar kartındaki **Bildirim** düğmesiyle kapatılır. Windows'ta tarayıcının bildirimlerine izin verilmiş olmalı (Ayarlar → Sistem → Bildirimler).
- **ıstakayı düzenle:** paneldeki **Otomatik düzenle** butonuna basınca oyundaki ıstakan dizilir. Önce seri perler, sonra kalan taşlardaki çiftler, sonra yarım perler soldan yan yana gelir; işine yaramayan taşlar sağ alt köşeye toplanır. Çiftle açma ihtimalin seriden yüksekse (5 çift dahil) ya da çift açtıysan çiftler en başa gelir; seriyle açabiliyorsan seriler önce gelir. Yanındaki **Çift diz** ve **Seri diz** butonlarıyla bu seçimi kendin yapabilirsin: çiftleri ya da serileri en başa dizer, seçtiğin biçim o el boyunca otomatik dizmede de kullanılır. **Otomatik düzenle**ye basınca ya da yeni el başlayınca yine motor seçer. **Çekince ve atınca otomatik düzenle** açıkken (varsayılan) yeni el dağıtılınca, her taş çektiğinde ve attığında ıstaka kendiliğinden yeniden dizilir; bunun için panelin açık olması gerekir. Oyunun kendi dizme fonksiyonunu kullanıyor, sadece ıstakanın görünümünü değiştiriyor. Oyunda "perleri otomatik birleştir" ayarı açıksa gruplar per olarak da birleşir.
- **son el:** sıra sana gelip taşını çektiğinde, çektiğin taşla birlikte bakar: sıra sana bir daha gelmeyecekse ve açamıyorsan elini korumayı bırakır. Sıra sende değilken bu uyarıyı göstermez. Ortada 3 taş kaldıysa sonraki oyuncunun işine yarayabilecek taşı, 2 ya da 1 taş kaldıysa işine yaramayacak taşı önerir. Okey ve işlek taşlar hiçbir zaman önerilmez.
- **rakip okuma:** attığın taşın senden sonraki oyuncuya yarama riski (düşük / orta / yüksek) ve sebebi
- **rakip bitişe yakın uyarısı:** her rakibin masaya kaç taş koyduğunu sayar, açmış bir rakibin elinde 6 ya da daha az taş kaldıysa uyarır. Açtıysan perde olmayan yüksek taşları önce attırır (el biterse elinde kalanların toplamı ceza yazılır). Bitişe yakın olan senden sonraki oyuncuysa ona yarayacak taşı vermemeye daha çok dikkat eder. Eli baştan izlemediyse (oyun ortasında bağlandıysa) bu uyarıyı vermez.
- **bütün rakipler:** atılan taşlar bölümünde her rakip için açıp açmadığı (seri / çift), elinde tahminen kaç taş kaldığı, yerden topladığı taşlar ve bolca attığı renk yazar. 101'de attığın taşı sadece senden sonraki oyuncu alabildiği için atma önerisinde risk hesabı yine ona göre yapılır.
- **okeyi saklama:** okeysiz de açabiliyorsan okeyi perlere koymamanı, elde tutmanı söyler; ıstakayı dizerken okeyi ayrı bırakır. Açmak için okey gerekiyorsa bunu belirtir. Açtıktan sonra okeyi masaya işlemek bitişi hızlandırmıyorsa okeyi son taş olarak atmak için saklamanı önerir (okeyle bitmek iki kat yazar). Son elde (ortada sana bir çekiş daha kalmayacak kadar taş varken) okey saklanmaz: ıstakada ve açılışta yerden aldığın taşla birlikte perlere katılır.
- **kazanma tahmini:** en üstteki sıra kartının sağında bu eli senin bitirme ihtimalin yüzde olarak yazar (yeşil %50 ve üstü, turuncu %20-50, kırmızı altı). Bitişe kaç doğru taş kaldığına, açıp açmadığına, çekişte işe yarar taş gelme ihtimaline, ortada kalan tur sayısına, rakiplerin açıp açmadığına ve açmış rakiplerin elinde kalan taşa bakar. Ağırlıklar kendi kendine oynatılan yüzlerce elden çıkarıldı; gerçek rakiplere karşı yaklaşık bir tahmindir.
- **maç sonu sıralaması:** oyunun Puan Durumu tablosunu okur (panel açıkken ~15 sn'de bir) ve maç bittiğinde 1. ve 2. olma ihtimalini yazar; yanında kaç el kaldığı ve şu anki sıran görünür. Düşük puan iyidir. Kalan eller kaba bir ceza modeliyle (biten -101, okeyle/çiftle ×2; açmayan 202; açan elinde kalanlar) binlerce kez simüle edilir, süren el için kazanma tahminin kullanılır.
- açmaya hazırsan yeşil çerçeveli "Açabilirsin!" uyarısı; açtıysan masaya işleyebileceğin taşlar. Seri açtıysan ve masada açılmış bir çift varsa (kim açmış olursa olsun) elindeki çiftleri de masaya koyabileceğini söyler, o çiftleri attırmaz, tek taşının eşi yerdeyse aldırır. Çift açtıysan ya da bu durumdaysan masaya konabilecek çiftlerin oyundaki ıstakanda sarı **ÇİFT** çerçevesiyle, panelde sarı çerçeveyle gösterilir; Enter (ya da Aç) onları masaya koyar.
- **Aç / İşle butonu:** sıra sendeyken ve taşını çektikten sonra "Açabilirsin!" kutusunda **Aç** butonu çıkar. Basınca perlerini masaya açar (seriyle açabiliyorsan seri, değilse çift; okeyi saklaman öneriliyorsa okeyi elde tutar), ardından sunucunun işlenebilir dediği taşları masadaki perlere işler. Açtıktan sonra elinde yeni per ya da çift oluşursa "Kalan taşlarını da aç" kutusu çıkar; **Aç** (işlenecek taş da varsa **Aç ve işle**) önce onları açar, sonra işler. Sadece işlenecek taş varsa "Masaya işleyebileceğin" kutusunda **İşle** butonu çıkar. Okey hiçbir zaman işlenmez, elde en az bir taş bırakılır. Oyunun kendi "Hepsini Aç" ve pere ekleme fonksiyonlarını kullanır, her hamleyi sunucu denetler; kabul edilmeyen hamle panelde yazar. Taş atmayı sana bırakır.
- **bitiş:** açtıktan sonra elinde kaç boşta taş kaldığını ve bitmek için en az kaç doğru taş gerektiğini gösterir. Sonraki çekişte bitme ihtimalini ve hangi taşlar gelirse biteceğini yazar. Elindeki taşlarla bitebiliyorsan "Bitebilirsin!" der ve son olarak hangi taşı atacağını (okeyle bitiş dahil) önerir. Bitişe yakınken, atınca bitme ihtimalini en yüksek tutan taşı tercih eder.
- masadaki perler ve kimin açtığı
- seri açma puanın (x / 101) veya çift sayın (x / 5)
- ortadan çekince işine yarayacak taş gelme olasılığı ve en çok işine yarayacak taşlar
- elindeki en iyi per dizilişi
- **yarım perler:** bir taşı eksik perlerin, hangi taşın tamamlayacağı ve gelme yüzdesi
- **kalan taşlar tablosu:** 4 renk × 13 sayı; her taştan oyunda kaç tane kaldığı, bitenler, elindekiler. Üzerine gelince gelme ihtimali yazar.
- elindeki taşlar, gösterge, okey, ortada kalan taş sayısı
- sıranın kimde olduğu, her oyuncunun attığı ve yerden aldığı taşlar

Olasılıklar, henüz görülmemiş taşlara göre hesaplanıyor: elin, gösterge, yere atılan ve masaya açılan taşlar düşülüyor.

## Kurulum (Chrome veya Edge)

1. Adres çubuğuna `chrome://extensions` yaz (Edge'de `edge://extensions`).
2. Sağ üstten **Geliştirici modu**nu aç.
3. **Paketlenmemiş öğe yükle** butonuna bas ve bu klasördeki `extension` klasörünü seç.
4. Araç çubuğundaki yapboz simgesinden **Okey Asistan**'ı sabitle.
5. Altınstar oyun sayfasını aç (açıksa **yenile**). Uzantı oyunun bağlantısını sayfa yüklenirken yakalıyor.
6. Okey Asistan simgesine tıkla, yan panel açılır. Bir 101 masasına oturunca taşlar görünür.

Uzantıyı yeniden yükledikten sonra oyun sayfasını yenilemene gerek yok. Uzantı açık oyun sekmesine kendini otomatik bağlar, sayfada kalan eski sürümü durdurup masanın durumunu ondan devralır. (Bu devralma özelliğinden önceki bir sürüm sayfada çalışıyorsa oyun sayfasını bir kez yenilemen gerekir.) Panel boş kalırsa sağ üstteki **⟳** butonuna bas, dinleyiciyi oyuna yeniden takar ve paneli yeniler. El ortasında bağlanırsa koltuğunu ve oyun sırasını birkaç hamle içinde kendisi bulur.

## Nasıl çalışıyor

Oyun masayı canvas'a çizdiği için taşlar sayfadan okunamıyor. Bunun yerine uzantı, oyunun sunucuyla konuştuğu WebSocket mesajlarını dinliyor ve çözüyor. Kendi başına sunucuya hiçbir şey göndermiyor; sadece sen Aç / İşle butonuna basınca oyunun kendi açma ve işleme fonksiyonlarını çağırıyor.

Aç / İşle butonu dışında uzantı oyunda hamle yapmaz. Oyunun üstündeki işaretler için uzantı, oyunun ıstaka nesnesini yakalayıp taşların ekrandaki yerini okuyor ve canvas'ın üstüne tıklamayı engellemeyen çerçeveler koyuyor. Bu kısım oyunun iç yapısına bağlı. Oyun güncellenirse işaretler kayabilir ya da görünmeyebilir. O durumda kutuyu kapat, panel çalışmaya devam eder.

| Dosya | Görev |
|---|---|
| `extension/src/core.js` | İkili mesaj çözücü + masa durumu |
| `extension/src/hook.js` | Oyun sayfasında WebSocket'i dinler |
| `extension/src/overlay.js` | Istakadaki taşların üstüne işaret çizer |
| `extension/src/relay.js` | Durumu sayfadan uzantıya iletir |
| `extension/src/background.js` | Durumu saklar, paneli açar |
| `extension/panel/engine.js` | Öneri motoru: per arama, çift, olasılık, işlek taş kontrolü |
| `extension/panel/` | Yan panel arayüzü |
| `docs/protokol-notlari.md` | Çözülen mesaj formatı |

## Test

```
node extension/test/core.test.js
node extension/test/engine.test.js
```

Çekirdek testleri, canlı masadan yakalanan gerçek mesaj baytlarını kullanıyor.


## Bilinen eksikler

- Oyunun üstündeki işaretler, uzantı oyun ortasında bağlandıysa ıstakaya ilk yeni taş geldiğinde (çekince) görünmeye başlar. Sayfayı yenileyerek girersen hemen görünür.
- Masadaki serilerde okeyin hangi sayının yerine geçtiği, taşların sırasından çıkarılıyor. Canlıda doğrulanacak.
- Seriler 1-2-3 gibi başlayabilir; 12-13-1 seri sayılmıyor.
- Rakip okuma sadece senden sonraki oyuncuya bakıyor ve sezgisel çalışıyor. Rakibin elini tahmin etmiyor.
- Oyuncu adları masaya oturulurken gelen mesajdan okunuyor. Uzantı sen masaya oturduktan sonra bağlandıysa adlar görünmez, oyuncular sadece konumlarıyla (senden önceki / karşındaki / senden sonraki) yazılır; oyun sayfasını yenileyince düzelir.
