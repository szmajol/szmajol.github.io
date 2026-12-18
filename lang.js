// (v74) NYELV: magyar (alap, minden marad ahogy volt) / angol (minden kiírt szöveg lefordítva)
// A játék kódja magyar marad: a fordítás ott történik, ahol a szöveg a képernyőre / táblára kerül.
(function () {
  'use strict';
  let lang = 'hu'; try { if (localStorage.getItem('lab_lang') === 'en') lang = 'en'; } catch (e) { }
  window.LAB_LANG = lang;
  window.setLabLang = l => { if (l === lang) return; try { localStorage.setItem('lab_lang', l); } catch (e) { } location.reload(); };
  window.trNames = () => [];
  window.trMiss = new Set();
  document.documentElement.lang = lang;
  const btns = () => { for (const b of document.querySelectorAll('[data-lang]')) { b.classList.toggle('on', b.dataset.lang === lang); b.onclick = () => window.setLabLang(b.dataset.lang); } };
  btns();
  if (lang !== 'en') { window.tr = s => s; return; }

  // magyar ¦ angol
  const D = `
nem található kar/fej a modellben¦no arm/head found in the model
← VEGYI · BIZTONSÁG · SZERVER · ORVOSI¦← CHEMICAL · SECURITY · SERVER · MEDICAL
1. MŰTŐ¦OPERATING ROOM 1
2. MŰTŐ¦OPERATING ROOM 2
BIO LABOR¦BIO LAB
CSONT ÉS HÚS¦BONE AND FLESH
FORDULJ VISSZA¦TURN BACK
HALÁLOS¦DEADLY
KETRECEK¦CAGES
KLÓN CSARNOK¦CLONE HALL
MINDEN KLÓN ÉHES¦EVERY CLONE IS HUNGRY
NAGY VEGYI LABOR¦BIG CHEMICAL LAB
NE IDD MEG¦DO NOT DRINK
NE MENJ TOVÁBB¦GO NO FURTHER
NEM FÁJ¦IT WILL NOT HURT
ŐK IS JÁTÉKOSOK VOLTAK¦THEY WERE PLAYERS TOO
TITKOS LABOR¦SECRET LAB
B SZEKTOR¦SECTOR B
C SZEKTOR¦SECTOR C
GROX RAKÉTA¦GROX ROCKET
ÜZEMANYAG¦FUEL
IRODA¦OFFICE
KARANTÉN¦QUARANTINE
LABOR A¦LAB A
TESZT 13¦TEST 13
TŰZVESZÉLY¦FIRE HAZARD
BAJUSZ¦MUSTACHE
BASEBALL SAPKA¦BASEBALL CAP
BORSÓ NÖVÉNY¦PEA PLANT
CILINDER¦TOP HAT
CSEREPES NÖVÉNY¦POTTED PLANT
JÁVORSZARVAS¦MOOSE
KÖZLEKEDÉSI BÓJA¦TRAFFIC CONE
MONOKLI¦MONOCLE
PILLANGÓ¦BUTTERFLY
PROPELLERES SAPKA¦PROPELLER HAT
RÓZSASZÍN SAPKA¦PINK HAT
VÖDÖR¦BUCKET
+13 TÖLTÉNY FÉR A TÁRBA¦+13 ROUNDS IN THE MAGAZINE
BALTA¦AXE
CSÁKÁNY¦PICKAXE
ELVÉRZEL¦BLEED OUT IN
NEM VÉRZEL¦NOT BLEEDING
ÖNTÖDE¦FOUNDRY
SZELLŐZŐ CSARNOK¦VENTILATION HALL
NE ÁLLJ MEG¦DON'T STOP
FERTŐZÖTT¦INFECTED
LÁTOD, HOL BUJKÁLNAK!¦YOU CAN SEE WHERE THEY HIDE!
A SZÖRNY LÁT TÉGED! (PIROS)¦THE MONSTER CAN SEE YOU! (RED)
KALAPÁCS¦HAMMER
ERŐSEBBET LŐ¦SHOOTS HARDER
FA DARAB¦WOOD PIECE
FÉNYLŐ RÚD¦GLOW STICK
HALK LÖVÉS, NINCS TORKOLATTŰZ¦QUIET SHOT, NO MUZZLE FLASH
HÁT/CSUKLÓ TAPASZ¦BACK/WRIST PATCH
NAGY HÁTI TÁSKA¦BIG BACKPACK
HÁTI TÁSKA¦BACKPACK
HILL TABLETTA¦HEAL TABLET
MŰANYAG¦PLASTIC
NARANCS¦ORANGE
PISZTOLY TÖLTÉNY¦PISTOL AMMO
PISZTOLY¦PISTOL
POR¦POWDER
PUSKA CSŐ¦GUN BARREL
PUSKA TÁR¦GUN MAGAZINE
PUSKA TÁVCSŐ¦RIFLE SCOPE
PUSKAPOR¦GUNPOWDER
REVOLVER TÁR¦REVOLVER MAGAZINE
REVOLVER TÖLTÉNY¦REVOLVER AMMO
RIFLE TÖLTÉNY¦RIFLE AMMO
RUGÓ¦SPRING
SHOTGUN TÖLTÉNY¦SHOTGUN AMMO
SZÉN¦COAL
SZÍNES FA DARAB: ÁTSZÍNEZI¦COLORED WOOD: RECOLORS IT
SZÍNES PUSKA CSŐ: ÁTSZÍNEZI¦COLORED BARREL: RECOLORS IT
SZÍNES VÁLLTÁMLA: ÁTSZÍNEZI¦COLORED STOCK: RECOLORS IT
TÁVCSŐ (PC: JOBB KLIKK)¦SCOPE (PC: RIGHT CLICK)
TŰZIJÁTÉK¦FIREWORK
VÁLLTÁMLA¦GUN STOCK
VAS DARAB¦IRON PIECE
!! RIASZTÁS !!¦!! ALARM !!
← ELŐTÉR · ORVOSI · BIZTONSÁG · SZERVER →¦← LOBBY · MEDICAL · SECURITY · SERVER →
B SZEKTOR LEZÁRVA¦SECTOR B LOCKED
RECEPCIÓ¦RECEPTION
RENDSZER¦SYSTEM
BOCSÁSS MEG¦FORGIVE ME
B-SZINT RAKTÁR¦LEVEL B STORAGE
CELLA¦CELL
ÉLETJEL: 0¦LIFE SIGNS: 0
ELKÜLÖNÍTŐ¦ISOLATION
ELSZABADULT¦IT ESCAPED
FERTŐTLENÍTÉS¦DISINFECTION
KÖTELEZŐ¦REQUIRED
FERTŐTLENÍTŐ¦DISINFECTION
FIGYELEM¦WARNING
GALÉRIA¦GALLERY
HÁLÓTEREM¦DORMITORY
HULLAHÁZ¦MORGUE
IGAZGATÓ¦DIRECTOR
IRODÁK¦OFFICES
JÁRDA ↓¦WALKWAY ↓
KAPCSOLAT MEGSZAKADT¦CONNECTION LOST
KAZÁNHÁZ¦BOILER ROOM
LEZÁRVA – KARANTÉN¦LOCKED – QUARANTINE
MÉG ÉLNEK¦STILL ALIVE
MÉRGEZŐ VEGYSZER¦TOXIC CHEMICAL
MIND FERTŐZÖTT¦ALL INFECTED
MIND MEGHALTAK¦THEY ALL DIED
MINTA 13: SZÖKÉS¦SAMPLE 13: ESCAPED
MINTA ÉLETJEL: ???¦SAMPLE LIFE SIGNS: ???
NE MENJ BE¦DO NOT ENTER
NE NYISSA KI¦DO NOT OPEN
NEM VAGYUNK EGYEDÜL¦WE ARE NOT ALONE
NYOMÁS: HIBA¦PRESSURE: ERROR
TARTÁLY 3: 37.2°C¦TANK 3: 37.2°C
TARTÁLY CSARNOK¦TANK HALL
VEGYI LABOR¦CHEMICAL LAB
VAGY EGÉR¦OR MOUSE
ARC:¦FACE:
KIDOBOTT:¦DISCARDED:
SZERVEREK¦SERVERS
VÁROD A TÖBBIEKET¦WAITING FOR THE OTHERS
(A TÁBLÁN)¦(ON THE BOARD)
(A TÁSKÁDBAN)¦(IN YOUR PACK)
(AZ ASZTALON)¦(ON THE TABLE)
(PRÓBA)¦(TRY-ON)
(SZÖRNY)¦(MONSTER)
(TÁSKA + ASZTAL)¦(PACK + TABLE)
(VENDÉG)¦(GUEST)
/ 2 EMBER¦/ 2 PEOPLE
EMBER¦PEOPLE
[A CSŐBEN: ÉLES!]¦[IN THE BARREL: LIVE!]
[A CSŐBEN: VAK]¦[IN THE BARREL: BLANK]
KUPAC:¦PILE:
MOST:¦NOW:
= BESZÉD¦= TALK
BETŰ):¦LETTERS):
DÁRDA¦DART
DB LESZ BELŐLE¦PCS WILL BE MADE
DB¦PCS
ÉLES (PIROS),¦LIVE (RED),
ÉLES (PIROS)¦LIVE (RED)
HAZUDOTT!¦LIED!
HAZUDOTT?)¦LIED?)
HELY)¦SLOTS)
IGAZAT MONDOTT!¦TOLD THE TRUTH!
ISZIK!¦DRINKS!
KELL)¦NEEDED)
LAP)¦CARDS)
LAPOT¦CARDS
LERAKOTT¦PLAYED
LŐ MAGÁRA...¦SHOOTS THEMSELF...
LŐ MAGÁRA¦SHOOTS THEMSELF
MEGNYOMTA A GOMBOT!¦PRESSED THE BUTTON!
MP MÚLVA¦SEC LEFT
MP¦SEC
NYERT!¦WON!
NYERT¦WON
PIROS GOMB: HAZUDOTT?¦RED BUTTON: LIED?
POHARAT VÁLASZT...¦IS PICKING A GLASS...
SZAVAZAT¦VOTES
TÁRGY HELYRE VÁR¦ITEMS WAITING FOR SPACE
TÁRGY VAN BENNE¦ITEMS INSIDE
TÁRGY¦ITEMS
TÖLTÉNY)¦ROUNDS)
TÖLTÉNY¦ROUNDS
TÚLÉLTE!¦SURVIVED!
VAK (KÉK)¦BLANK (BLUE)
X: GOMB¦X: BUTTON
(A TÜKÖRBEN TE IS LÁTOD)¦(YOU CAN SEE IT IN THE MIRROR)
(DARTS, MAX 6)¦(DARTS, MAX 6)
(ELŐZŐ:¦(PREVIOUS:
(ÉS HALLOD IS, AMI TÖRTÉNIK)¦(AND YOU HEAR WHAT HAPPENS)
(KÁRTYA, MAX 6)¦(CARDS, MAX 6)
(PUSKA, MAX 4)¦(SHOTGUN, MAX 4)
) – a többieket így is hallod¦) – you can still hear the others
)! TÖLTSD ÚJRA AZ OLDALT¦)! RELOAD THE PAGE
), ÚJRA...¦), RETRYING...
KÖR¦ROUND
POHÁR)¦GLASS)
PRÓBA)¦TRY)
CIGI (+1 ÉLET)¦CIGARETTE (+1 LIFE)
DURR! (¦BANG! (
KATT... ÉLETBEN MARADT (¦CLICK... STILL ALIVE (
LEVÁGTA A CSÖVET (DUPLA SEBZÉS)¦SAWED THE BARREL (DOUBLE DAMAGE)
MÉRGEZETT VODKA!¦POISONED VODKA!
NAGYÍTÓ¦MAGNIFIER
RÉSZEG LETT! (¦GOT DRUNK! (
SIMA VODKA, SEMMI BAJA¦PLAIN VODKA, ALL GOOD
SÖR¦BEER
KAROK (R):¦ARMS (R):
TE JÖSSZ!¦YOUR TURN!
VÁLASZT POHARAT¦PICKS A GLASS
<- BEJÁRAT¦<- ENTRANCE
<- TÁRGYAK¦<- ITEMS
▲▼ VÁLASZT¦▲▼ SELECT
▼ IDE TEDD ▼¦▼ PUT IT HERE ▼
◀ ▶ = MÁSIK JÁTÉKOS¦◀ ▶ = OTHER PLAYER
←→ ITEM, BAL KLIKK: HASZNÁL, F: PUSKA, X: PIROS GOMB¦←→ ITEM, LEFT CLICK: USE, F: SHOTGUN, X: RED BUTTON
←→ LAP, KLIKK: JELÖL, ENTER: BEDOB (¦←→ CARD, CLICK: MARK, ENTER: PLAY (
←→ POHÁR, BAL KLIKK: MEGISZOD¦←→ GLASS, LEFT CLICK: DRINK
★ RITKA ★¦★ RARE ★
RITKA¦RARE
0 / 2 EMBER¦0 / 2 PEOPLE
6 KAMRA 1 GOLYÓ¦6 CHAMBERS 1 BULLET
A BOT INGYENES, NEM ÉR SEMMIT¦THE STICK IS FREE, IT'S WORTH NOTHING
A böngésző most nem használja a videokártyát, ezért laggolhat a játék. Chrome: Beállítások → Rendszer → kapcsold be a grafikus gyorsítást, majd indítsd újra a böngészőt.¦The browser is not using your graphics card, so the game may lag. Chrome: Settings → System → turn on graphics acceleration, then restart the browser.
A böngésző nem jelez VR-t. Próbáld a Meta Quest Böngészőben (nem telepített appként).¦The browser reports no VR. Try the Meta Quest Browser (not an installed app).
A CSERE ZSÁKOT CSAK ELADNI LEHET¦THE TRADE BAG CAN ONLY BE SOLD
A DOHÁNYZÁS¦SMOKING
A HOST KILÉPETT¦THE HOST LEFT
A KASSZÁNÁL MEGVEHETED.¦YOU CAN BUY IT AT THE CHECKOUT.
A LEGRÉGEBBI RÚD VISSZAKERÜLT A TÁBLÁRA¦THE OLDEST STICK WENT BACK TO THE BOARD
A MÁSIK LÁDÁJA¦THE OTHER'S CHEST
A MÁSIK OLDALON VAGY¦YOU ARE ON THE OTHER SIDE
A NEVED A FEJED FÖLÖTT LÁTSZIK¦YOUR NAME SHOWS ABOVE YOUR HEAD
A REVOLVER:¦THE REVOLVER:
A SAND BOX DOLGAI NEM JÖHETNEK ÁT¦SAND BOX THINGS CAN'T COME THROUGH
A SZOBA TELE VAN¦THE ROOM IS FULL
A SZÖRNY NYERT! (¦THE MONSTER WON! (
A TÁBLÁRÓL¦FROM BOARD
A TÁRGYAID A TÁBLÁRA KERÜLTEK¦YOUR ITEMS WENT TO THE BOARD
A TÁRGYAK A TÁBLÁDRA KERÜLTEK¦THE ITEMS WENT TO YOUR BOARD
A TE LÁDÁD¦YOUR CHEST
A TIÉD = FELVESZED¦YOURS = PUT IT ON
A TIÉD! A TÜKÖRNÉL VEDD FEL.¦IT'S YOURS! PUT IT ON AT THE MIRROR.
A TIÉD¦YOURS
A TITKOS AJTÓ MÖGÖTT SOK TÁRGYAT TALÁLSZ¦YOU FIND LOTS OF ITEMS BEHIND THE SECRET DOOR
AJTÓ BALRA, A TÚLOLDALON¦DOOR ON THE LEFT, OTHER SIDE
AJTÓ JOBBRA¦DOOR ON THE RIGHT
AJTÓ¦DOOR
ALANY 13: HALOTT¦SUBJECT 13: DEAD
ALANY 14: HALOTT¦SUBJECT 14: DEAD
ALANY 15: ???¦SUBJECT 15: ???
ÁLLAPOT:¦STATUS:
ÁT AZ AJTÓN¦THROUGH THE DOOR
ÁTVÁLTOZÁS¦TRANSFORM
ÁTVÁLTOZÓ¦TRANSFORMER
AZ ASZTAL TELE - ÁTKERÜLTÉL EGY MÁSIK SZERVERRE¦THE TABLE IS FULL - YOU WERE MOVED TO ANOTHER SERVER
AZ ASZTALON:¦ON THE TABLE:
B L Ö F F¦B L U F F
B/Y = MEGESZED¦B/Y = EAT IT
BAL KLIKK: DOBÁS - CÉLOZZ KICSIT FÖLÉ!¦LEFT CLICK: THROW - AIM A BIT HIGHER!
BAL KLIKK: ELSÜTÖD!¦LEFT CLICK: FIRE!
BAL KLIKK: VEDD FEL A DÁRDÁT AZ ASZTALRÓL¦LEFT CLICK: TAKE THE DART FROM THE TABLE
BAL KLIKK¦LEFT CLICK
JOBB KLIKK¦RIGHT CLICK
BAL¦LEFT
JOBB¦RIGHT
BARKÁCSASZTAL¦CRAFTING TABLE
BÁRMIT PÓTOL (1x)¦REPLACES ANYTHING (1x)
BE THE MONSTER: A SZÖRNY SZEME¦BE THE MONSTER: THE MONSTER'S EYES
BEHÚZVA¦PULLED IN
BEJÁRAT¦ENTRANCE
BEKERÜLT A TÁSKÁDBA¦WENT INTO YOUR PACK
BELÉPEK¦LET ME IN
TILOS BELÉPNI¦NO ENTRY
BELÉPNI¦ENTRY
TILOS¦NO
BENT VAGY (VENDÉG)¦YOU ARE IN (GUEST)
BENT:¦INSIDE:
BETESZEM:¦PUT IN:
BETÖLTÉS...¦LOADING...
Betöltés...¦Loading...
BIOLÓGIAI ANYAG¦BIOLOGICAL MATERIAL
BIO-TRANSZPORT¦BIO TRANSPORT
BLÖFF¦BLUFF
BOLT¦SHOP
BOT¦STICK
BOTKORMÁNY¦THUMBSTICK
BÖKD MEG A LAPOKAT, A: BEDOB (¦POKE THE CARDS, A: PLAY (
böngésző¦browser
B-SZINT¦LEVEL B
BÚJJ EL!¦HIDE!
BÚJÓ¦HIDER
CELLÁK¦CELLS
CÉLOZZ VALAKIRE!¦AIM AT SOMEONE!
CIGI¦CIGARETTE
CSAK FEGYVERREL MENJ KI¦GO OUT ONLY WITH A WEAPON
CSAK ORVOSNAK¦DOCTORS ONLY
CSATLAKOZÁS...¦JOINING...
CSERE ZSÁK¦TRADE BAG
CSŐ ERŐSÍTŐ¦BARREL BOOSTER
DELETE = TÖRLÉS ENTER = MENTÉS¦DELETE = ERASE ENTER = SAVE
DELETE = TÖRLÉS KILÉP = KILÉPÉS¦DELETE = ERASE EXIT = LEAVE
DINAMIT¦DYNAMITE
DOB:¦THROWS:
DÖNTETLEN - ÚJRA!¦DRAW - AGAIN!
DÖNTETLEN¦DRAW
DUPLA¦DOUBLE
TRIPLA¦TRIPLE
EGÉR¦MOUSE
ELÁJULTÁL¦YOU FAINTED
ÉLES¦LIVE
ÉLET:¦LIVES:
ÉLET¦LIVES
ELKÜLÖNÍTÉS¦ISOLATION
ÉLŐ¦ALIVE
ELŐBB KELL EGY HÁT / CSUKLÓ TAPASZ¦YOU NEED A BACK / WRIST PATCH FIRST
ELŐBB MINDKETTEN NYOMJÁTOK MEG A GOMBOT¦BOTH OF YOU MUST PRESS THE BUTTON FIRST
ELŐBB VÁLASSZ EGY KALAPOT!¦PICK A HAT FIRST!
ELŐBB VEDD LE A FEGYVERT A HÁTADRÓL¦TAKE THE WEAPON OFF YOUR BACK FIRST
ELŐBB VEDD MEG A KASSZÁNÁL!¦BUY IT AT THE CHECKOUT FIRST!
ELVISZEM A ZSÁKOT¦TAKE THE BAG
ELVISZEM¦TAKE IT
EMBERI SZERV¦HUMAN ORGAN
EMELD A FEJEDRE¦LIFT IT TO YOUR HEAD
EMELD A SZÁDHOZ!¦LIFT IT TO YOUR MOUTH!
Engedélyezd a mikrofont...¦Allow the microphone...
ENTER = BELÉPÉS / LÉTREHOZÁS¦ENTER = JOIN / CREATE
EZ A SZOBA TELE VAN¦THIS ROOM IS FULL
EZ CSAK A SAFE ZONE-BAN MEGY¦THIS ONLY WORKS IN THE SAFE ZONE
Ez egy telepített 2D-s app ablak, itt a Quest nem enged VR-t.¦This is an installed 2D app window, the Quest does not allow VR here.
EZ MÁR A TIÉD! A TÜKÖRNÉL VEDD FEL.¦YOU ALREADY OWN THIS! PUT IT ON AT THE MIRROR.
Ezen a gépen nincs VR: játssz PC-n (gomb lent), vagy nyisd meg a Meta Quest böngészőjében.¦No VR on this device: play on PC (button below), or open it in the Meta Quest browser.
EZT NEM LEHET A TÁSKÁBA TENNI¦THIS CAN'T GO IN THE PACK
EZT NEM LEHET BEOLVASZTANI¦THIS CAN'T BE MELTED
EZT NEM LEHET MAGADRA TENNI¦YOU CAN'T WEAR THIS
F: VEDD FEL A REVOLVERT!¦F: PICK UP THE REVOLVER!
FEGYVEREK, FEJLÁMPA¦WEAPONS, HEADLAMP
FEGYVER¦WEAPON
FEHÉR¦WHITE
FEJLÁMPA¦HEADLAMP
FEJLESZTÉSEK: TEDD RÁ A FEGYVERT + AZ ALKATRÉSZT¦UPGRADES: PUT THE WEAPON + THE PART ON IT
FEKETE¦BLACK
FELPRÓBÁLTAD! MEGVEHETED A KASSZÁNÁL.¦YOU TRIED IT ON! BUY IT AT THE CHECKOUT.
FELVESZEM¦PUT ON
FELVETTED:¦PUT ON:
FENT: BE A TÁBLÁBA LENT: KIADÓ¦TOP: INTO THE BOARD BOTTOM: OUTPUT
FOGD MEG A REVOLVERT ÉS HÚZD MEG!¦GRAB THE REVOLVER AND PULL THE TRIGGER!
FOGD MEG A REVOLVERT,¦GRAB THE REVOLVER,
HÚZD MEG A RAVASZT!¦PULL THE TRIGGER!
FOGD MEG, EMELD A FEJEDHEZ, ENGEDD EL¦GRAB IT, LIFT IT TO YOUR HEAD, LET GO
FOGD MEG: A KEZEDBE KERÜL EGY¦GRAB: YOU GET ONE IN YOUR HAND
FOGJ MEG EGY POHARAT (MARKOLAT) ÉS IDD MEG!¦GRAB A GLASS (GRIP) AND DRINK IT!
FORDÍTSD FEJJEL LEFELÉ, HOGY KIFOLYJON!¦TURN IT UPSIDE DOWN TO POUR IT OUT!
FŐ FOLYOSÓ¦MAIN HALLWAY
FUSS¦RUN
FŰRÉSZ¦SAW
GAMA¦DUMMY
GÖRGŐ¦WHEEL
GYÓGYSZEREK¦MEDICINE
HÁLÓZATI HIBA (¦NETWORK ERROR (
HANGERŐ:¦VOLUME:
HANGERŐ¦VOLUME
HANGTOMPÍTÓ¦SILENCER
HÁTI TÁSKA MELLÉ NEM FÉR FEGYVER A HÁTADRA¦NO ROOM FOR A WEAPON ON YOUR BACK NEXT TO THE PACK
HÁTRA - ELŐRE, LŐJ¦BACK - FORWARD, SHOOT
HIÁNYZIK VALAMI?¦SOMETHING MISSING?
HIBA:¦ERROR:
HIBA¦ERROR
HIBÁS A kozvetito.json FÁJL¦THE kozvetito.json FILE IS BROKEN
HOST KILÉPETT...¦HOST LEFT...
HÚZD FEL, LŐJ¦PUMP IT, SHOOT
HÚZOGASD A FŰRÉSZT A PUSKA CSÖVÉN!¦MOVE THE SAW ON THE GUN BARREL!
HŰTŐ¦FRIDGE
IDE NEM JÖNNEK BE¦THEY DON'T COME IN HERE
INGYEN¦FREE
IP védelem: RÉSZLEGES – csak a szoba hostja láthatja az IP-címed (a teljeshez közvetítő szerver kell)¦IP protection: PARTIAL – only the room host can see your IP address (full protection needs a relay server)
IP védelem: TELJES – senki sem láthatja az IP-címed¦IP protection: FULL – nobody can see your IP address
IP védelem:¦IP protection:
IRÁNYÍTÁS¦CONTROLS
ÍRD BE A NEVED (MAX¦TYPE YOUR NAME (MAX
ÍRJ BE EGY KÓDOT, MAJD ENTER:¦TYPE A CODE, THEN ENTER:
ÍRJ BE ELŐBB EGY KÓDOT!¦TYPE A CODE FIRST!
ÍRJ BE ELŐBB EGY NEVET!¦TYPE A NAME FIRST!
ISKOLA¦SCHOOL
ITT LEHET PVP-ZNI¦PVP IS ALLOWED HERE
ITT NEM LEHET HARCOLNI¦NO FIGHTING HERE
ITT NÉZHETED A FUTÓ JÁTÉKOT¦WATCH THE RUNNING GAME HERE
ITT SENKI SEM BÁNTHAT¦NOBODY CAN HURT YOU HERE
JÁTÉK FUT - ÁLLJ A GÉP ELÉ¦GAME RUNNING - STAND AT THE MACHINE
JÁTÉK VÁRÓ¦GAME LOBBY
JÁTÉK VÉGE¦GAME OVER
JÁTÉK: OROSZ RULETT¦GAME: RUSSIAN ROULETTE
JÁTÉK:¦GAME:
JÁTÉKOSOK:¦PLAYERS:
JÁTÉKOS¦PLAYER
JOIN PLAYERS = ONLINE SZOBA JÁTÉKOSOKKAL¦JOIN PLAYERS = ONLINE ROOM WITH PLAYERS
K = irányítás súgó¦K = controls help
KACSA¦DUCK
KALAP LABOR¦HAT LAB
KALAP:¦HAT:
KALAPOK¦HATS
KAPCSOLÓDÁS A HOSTHOZ... (¦CONNECTING TO THE HOST... (
KARD¦SWORD
KASZINÓ¦CASINO
KASSZA¦CHECKOUT
KÉK DESZKA: BAL KLIKK = ODASZÖGEZED¦BLUE BOARD: LEFT CLICK = NAIL IT
KÉK DESZKA: ÜSS ODA A KALAPÁCCSAL¦BLUE BOARD: HIT IT WITH THE HAMMER
TÚL SOK DESZKA VAN KINT¦TOO MANY BOARDS PLACED
KÉK¦BLUE
KELL EGY SZABAD KÉZ A LÉZERHEZ¦YOU NEED A FREE HAND FOR THE LASER
KELL:¦NEEDED:
KENYÉR¦BREAD
KÉSZ, NYÍLJON¦READY, OPEN IT
KÉSZ:¦READY:
KÉSZ¦READY
KI A KÖVETKEZŐ?¦WHO IS NEXT?
KIADÁS¦TAKE OUT
KIJÁRAT¦EXIT
KILÉP¦EXIT
KINYÍLT! MENJ ÁT (VISSZA MÁR NEM TUDSZ)¦IT OPENED! GO THROUGH (NO WAY BACK)
KINYÚJTVA¦STRETCHED OUT
KIVÁLASZTVA:¦SELECTED:
KIVÉVE¦TAKEN OUT
KOCSMA¦PUB
KÓD:¦CODE:
KŐ PAPÍR OLLÓ¦ROCK PAPER SCISSORS
KŐ¦ROCK
PAPÍR¦PAPER
OLLÓ¦SCISSORS
LABOR ->¦LAB ->
LABOR¦LAB
LÁDA¦CHEST
LEGKEVESEBB PONT:¦FEWEST POINTS:
LEJÁRT AZ IDŐ - A BÚJÓK NYERTEK!¦TIME IS UP - THE HIDERS WON!
LEJÁRT AZ IDŐ¦TIME IS UP
LENDÍTSD ÉS ENGEDD EL!¦SWING AND LET GO!
LETETTE ELÉD A FÖLDRE¦PUT IT ON THE FLOOR IN FRONT OF YOU
LEÜTÖTTEK¦KNOCKED OUT
LEVESZEM¦TAKE OFF
LEVETTED A PRÓBÁT.¦YOU TOOK OFF THE TRY-ON.
LEVETTED:¦TOOK OFF:
LÉZER POINTER¦LASER POINTER
LILA¦PURPLE
LŐJ! (BAL KLIKK)¦SHOOT! (LEFT CLICK)
LŐJ! (RAVASZ)¦SHOOT! (TRIGGER)
MAGÁBAN IS ELÉG¦ENOUGH ON ITS OWN
MAJOM¦MONKEY
MÁR A TIÉD¦ALREADY YOURS
MÁR VAN RAJTAD LÁMPA¦YOU ALREADY WEAR A LAMP
MÁR VAN RAJTAD TAPASZ¦YOU ALREADY WEAR A PATCH
MÁR VAN RAJTAD TÁSKA¦YOU ALREADY WEAR A PACK
MARKOLAT: PUSKA VAGY ITEM / PIROS GOMB¦GRIP: SHOTGUN OR ITEM / RED BUTTON
MARKOLAT¦GRIP
MARKOLJ FEL EGY DÁRDÁT A KIS ASZTALRÓL!¦GRAB A DART FROM THE SMALL TABLE!
MAX GROSS 30480 KG BIO-HAZARD¦MAX GROSS 30480 KG BIO-HAZARD
MÉG ÉLEK?¦AM I ALIVE?
MÉG HIÁNYZIK VALAMI¦SOMETHING IS STILL MISSING
MÉG¦STILL
MEGHALTÁL¦YOU DIED
MEGSZAKADT A TRADE, A TÁRGYAID A TÁBLÁN VANNAK¦THE TRADE BROKE OFF, YOUR ITEMS ARE ON THE BOARD
MEGVESZEM¦BUY
MEGVETTED! A TÜKÖRNÉL VEDD FEL.¦BOUGHT! PUT IT ON AT THE MIRROR.
MELLÉ!¦MISS!
MENJ ÁT A MÁSIK OLDALRA¦GO TO THE OTHER SIDE
MENJETEK KETTEN UGYANABBA A SZOBÁBA¦TWO OF YOU GO INTO THE SAME ROOM
MILYEN LEGYEN?¦WHAT SHOULD IT BE?
MINDEN MEGVAN!¦YOU HAVE EVERYTHING!
MINDENT LEVETTÉL.¦YOU TOOK EVERYTHING OFF.
MINTA 13¦SAMPLE 13
MINTA RAKTÁR¦SAMPLE STORAGE
MINTÁK¦SAMPLES
Modell betöltési hiba, gömb kezek maradnak¦Model loading error, sphere hands stay
MOST NINCS FUTÓ JÁTÉK...¦NO GAME RUNNING NOW...
MUTASD!¦SHOW!
MUTASS RÁ A LÉZERREL + RAVASZ = KIVESZED¦POINT WITH THE LASER + TRIGGER = TAKE IT OUT
Mutass rá a lézerrel és kattints: kiveszed. N = bezárás¦Point with the laser and click: take it out. N = close
Mutass rá a lézerrel és kattints: kiveszed. B = bezárás¦Point with the laser and click: take it out. B = close
MUTASS RÁ, ÉS KATTINTS: KIADJA¦POINT AT IT AND CLICK: IT COMES OUT
NE DÖNTSD MEG¦DO NOT TILT
NE NÉZZ HÁTRA¦DO NOT LOOK BACK
NE NYISD KI¦DO NOT OPEN
NEM ELÉRHETŐ A KÖZVETÍTŐ¦THE RELAY IS UNAVAILABLE
NEM ÉRHETŐ EL, KÖVETKEZŐ SZOBA...¦UNAVAILABLE, NEXT ROOM...
NEM FÉR BE A TÁSKÁBA¦IT DOESN'T FIT IN THE PACK
NEM JUTSZ KI¦YOU WON'T GET OUT
NEM MEGY A KAPCSOLAT? ENGEDÉLYEZD A MIKROFONT!¦NO CONNECTION? ALLOW THE MICROPHONE!
NEM SIKERÜLT CSATLAKOZNI (HÁLÓZAT)¦COULD NOT JOIN (NETWORK)
Nem sikerült elindítani a VR-t:¦Could not start VR:
NEM VÁLASZOL A KÖZVETÍTŐ¦THE RELAY DOES NOT ANSWER
NEM¦NO
NÉMA¦MUTED
NÉV BEÁLLÍTÁS¦SET NAME
NÉV ELMENTVE:¦NAME SAVED:
NÉV:¦NAME:
NÉZD MEG A HOLOGRAMOT, NYOMD MEG A GOMBOT¦LOOK AT THE HOLOGRAM, PRESS THE BUTTON
NÉZED:¦WATCHING:
NINCS BENNE TURN SZERVER¦IT HAS NO TURN SERVER
NINCS ELÉG PAPÍRPÉNZED (MÉG¦NOT ENOUGH PAPER MONEY (ANOTHER
NINCS ELÉG PÉNZÉRMÉD¦NOT ENOUGH COINS
NINCS ILYEN ALKATRÉSZ A TÁBLÁN¦NO SUCH PART ON THE BOARD
NINCS ITT A MÁSIK EMBER¦THE OTHER PERSON IS NOT HERE
NINCS KIT NÉZNI¦NOBODY TO WATCH
NINCS KIVÁLASZTVA¦NOTHING SELECTED
NINCS NÁLAD HÁTI TÁSKA¦YOU HAVE NO BACKPACK
NINCS NÁLAD HOZZÁ VALÓ FEGYVER¦YOU HAVE NO WEAPON FOR IT
NINCS NÁLAD JÓ TÖLTÉNY¦YOU HAVE NO MATCHING AMMO
NINCS NET (PEERJS)¦NO INTERNET (PEERJS)
NINCS NET¦NO INTERNET
NINCS SZABAD KEZED¦YOU HAVE NO FREE HAND
NPC TEREM¦NPC HALL
NPC ÚJRA¦RESET NPC
NYERÉS¦WINS
NYOMD MEG A GOMBOT A SZOBORNÁL¦PRESS THE BUTTON AT THE STATUE
NYOMD MEG A GOMBOT¦PRESS THE BUTTON
Nyomd meg a gombot, és engedélyezd a VR-t.¦Press the button and allow VR.
NYOMJ 1-9 SZÁMOT (VAGY ◀ ▶)¦PRESS A NUMBER 1-9 (OR ◀ ▶)
NYOMJ MEG EGY GOMBOT A KONTROLLEREN...¦PRESS A BUTTON ON THE CONTROLLER...
NYOMJ MEG EGY GOMBOT...¦PRESS A KEY OR BUTTON...
OLVASZT¦MELT
ONLINE SZOBA¦ONLINE ROOM
OROSZ RULETT: A SZOBA SARKÁBÓL¦RUSSIAN ROULETTE: FROM THE ROOM'S CORNER
OROSZ RULETT¦RUSSIAN ROULETTE
VODKA RULETT¦VODKA ROULETTE
OROSZ¦RUSSIAN
RULETT¦ROULETTE
OSZTÁS...¦DEALING...
ŐK ITT VANNAK¦THEY ARE HERE
ÖL¦KILLS
PÁRBAJ:¦DUEL:
PIROS¦RED
PONTOKÉRT KALAPOK¦HATS FOR POINTS
PÖRÖG A PUSKA... (¦THE SHOTGUN IS SPINNING... (
PÖRÖG A REVOLVER...¦THE REVOLVER IS SPINNING...
PRÉS¦PRESS
PRÓBÁLD FEL¦TRY IT ON
PUSH TO TALK GOMB¦PUSH TO TALK BUTTON
PVP ARÉNA¦PVP ARENA
PVP: EGY VÉLETLEN JÁTÉKOS SZEME¦PVP: A RANDOM PLAYER'S EYES
RAKD AZ ASZTALRA EZEKET:¦PUT THESE ON THE TABLE:
RAKTÁR¦STORAGE
RAVASZ = GYÚJTÁS¦TRIGGER = LIGHT IT
RAVASZ = LÖVÉS¦TRIGGER = SHOOT
RAVASZ: KIVESZEL EGY SZÁLAT¦TRIGGER: TAKE ONE OUT
RAVASZ¦TRIGGER
ROOM KÓD¦ROOM CODE
RÓZSASZÍN¦PINK
SÁRGA¦YELLOW
SEGÍTSÉG¦HELP ME
SEMMI¦NOTHING
SIMA LAP¦PLAIN CARD
SÖRÉTES¦SHOTGUN
SZÁM = SOR ◀ ▶ VAGY ENTER = ÁLLÍTÁS¦NUMBER = ROW ◀ ▶ OR ENTER = CHANGE
SZAVAZOTT:¦VOTED:
SZAVAZZ PÁLYÁT:¦VOTE FOR A MAP:
SZAVAZZ: MIT JÁTSSZUNK?¦VOTE: WHAT SHALL WE PLAY?
SZEDD FEL ELŐBB, AMI A FÖLDÖN VAN¦PICK UP WHAT IS ON THE FLOOR FIRST
SZELETELJ VELE¦SLICE WITH IT
SZERVER FUT (HOST)¦SERVER RUNNING (HOST)
SZERVER INDÍTÁSA...¦STARTING SERVER...
SZÍN VÁLASZTÁS¦CHOOSE COLOR
SZÍVOD A CIGIT...¦YOU ARE SMOKING...
SZOBA:¦ROOM:
SZOBA¦ROOM
SZÖKÉS!!¦ESCAPE!!
SZÖRNY - VÁRJ¦MONSTER - WAIT
SZÖRNY FOLYOSÓ¦MONSTER HALLWAY
SZÖRNY¦MONSTER
Szörny modell hiba¦Monster model error
SZÖRNYEK: ÉSZAK TÁRGYAK: KELET NPC: DÉL¦MONSTERS: NORTH ITEMS: EAST NPC: SOUTH
SZÜRKE¦GRAY
TÁBLA, GÉPEK, CSERE SZOBÁK¦BOARD, MACHINES, TRADE ROOMS
TAPASZ A BAL KEZEDEN: MOST MÁR MAGADRA TEHETSZ FEGYVERT¦PATCH ON YOUR LEFT HAND: NOW YOU CAN WEAR WEAPONS
TÁR NAGYOBBÍTÓ¦BIGGER MAGAZINE
TÁRGY FOLYOSÓ¦ITEM HALLWAY
TÁRGYAK ->¦ITEMS ->
TÁRGYAK ÉS PVP ARÉNA¦ITEMS AND PVP ARENA
TÁRGYAK¦ITEMS
TARTSD A PUSKÁHOZ VAGY A SZEMEDHEZ!¦HOLD IT TO THE SHOTGUN OR TO YOUR EYE!
TÁSKA KIADÁSA¦GIVE OUT THE BAG
TÁVCSŐ¦SCOPE
TE JÖSSZ! (X)¦YOUR TURN! (X)
TE JÖSSZ! FOGD MEG¦YOUR TURN! GRAB IT
TE JÖTTÉL¦IT'S YOUR TURN
TEDD A SZÁDHOZ!¦PUT IT TO YOUR MOUTH!
TEGYÉL BELE TÁRGYAKAT¦PUT ITEMS IN IT
TELE VAN A TÁBLA (¦THE BOARD IS FULL (
TELE VAN A TÁR¦THE MAGAZINE IS FULL
TELE!¦FULL!
TELE, KÖVETKEZŐ SZOBA...¦FULL, NEXT ROOM...
TELE:¦FULL:
telepített app¦installed app
TESZT FOLYOSÓ¦TEST HALLWAY
TÖLTÉNYEK:¦ROUNDS:
TRADE SZOBÁK¦TRADE ROOMS
TRADE: KETTEN VAGYTOK¦TRADE: THERE ARE TWO OF YOU
TRADE: VÁRJ A MÁSIKRA¦TRADE: WAIT FOR THE OTHER
TÜKÖR¦MIRROR
TŰZ¦FIRE
ÚJ SZAVAZÁS¦NEW VOTE
ÚJ VERZIÓ (v¦NEW VERSION (v
ÚJ VERZIÓ! TÖLTSD ÚJRA AZ OLDALT¦NEW VERSION! RELOAD THE PAGE
ÚJRA LEHÍV¦CALL AGAIN
UTOLSÓ TÖLTÉNY¦LAST BULLET
UTOLSÓ¦LAST
ÜRES! ELENGEDVE ELDOBHATOD¦EMPTY! LET GO TO THROW IT
ÜRES¦EMPTY
ÜSD LE VELE¦KNOCK THEM OUT
VAK¦BLANK
VÁLASSZ EGY TÁRGYAT¦CHOOSE AN ITEM
VÁLASSZ KALAPOT A SZOBROKNÁL!¦CHOOSE A HAT AT THE STATUES!
VÁRAKOZÁS JÁTÉKOSOKRA...¦WAITING FOR PLAYERS...
VÁRJ, MÉG OLVASZT¦WAIT, STILL MELTING
VÉGE¦END
VERESÉG¦LOSSES
Verzió:¦Version:
VESZÉLY¦DANGER
VISSZA A LOBBYBA¦BACK TO THE LOBBY
VISSZA AZ ELŐTÉRBE¦BACK TO THE HALL
VISSZA¦BACK
VISSZAKERÜLT A TÁBLÁRA¦WENT BACK TO THE BOARD
VISSZAVESZEM¦TAKE BACK
VISSZAVESZ¦TAKE BACK
VR indítása...¦Starting VR...
VR jelzés:¦VR signal:
WebXR: nincs¦WebXR: no
WebXR: van¦WebXR: yes
Zárd be, és nyisd meg a sima¦Close it, and open the normal
Böngésző¦Browser
appban:¦app:
ZÖLD PIRULA¦GREEN PILL
ZÖLD¦GREEN
ZSÁK:¦BAG:
🎤 BESZÉLSZ¦🎤 TALKING
🎤 Mikrofon BE – a közelben lévők hallanak¦🎤 Microphone ON – people near you can hear you
🎤 Mikrofon nincs engedélyezve (¦🎤 Microphone is not allowed (
← KÖNYVTÁR · AULA · TORNATEREM →¦← LIBRARY · MAIN HALL · GYM →
1. TANTEREM¦CLASSROOM 1
2. TANTEREM¦CLASSROOM 2
3. TANTEREM¦CLASSROOM 3
4. TANTEREM¦CLASSROOM 4
5. TANTEREM¦CLASSROOM 5
6. TANTEREM¦CLASSROOM 6
7. TANTEREM¦CLASSROOM 7
8. TANTEREM¦CLASSROOM 8
13. SZ. ÁLTALÁNOS ISKOLA¦ELEMENTARY SCHOOL NO. 13
45. OLDAL 1-6. FELADAT¦PAGE 45, TASKS 1-6
A KÖNYV A BARÁTOD¦BOOKS ARE YOUR FRIENDS
BOLYGÓK¦PLANETS
CSEND!¦SILENCE!
DESSZERT: PUDING¦DESSERT: PUDDING
DOLGOZAT HOLNAP¦TEST TOMORROW
EBÉDLŐ¦CANTEEN
EGÉSZSÉGES¦HEALTHY
ÉNEKTEREM¦MUSIC ROOM
ÉTKEZÉS¦MEALS
FŐÉTEL: RAKOTT KRUMPLI¦MAIN: POTATO CASSEROLE
FUTÓVERSENY¦RUNNING RACE
HAZAI¦HOME
HÁZI FELADAT:¦HOMEWORK:
HIÁNYZÓK: -¦ABSENT: -
HIDEG ITAL¦COLD DRINKS
IDŐ¦TIME
IGEKÖTŐK¦PREFIXES
INNI: SZÖRP¦DRINK: SYRUP
ISKOLAI KÖZPONT – AULA¦SCHOOL CENTER – MAIN HALL
JELENTKEZZ!¦RAISE YOUR HAND!
JÚNIUS 12.¦JUNE 12
KÁVÉ¦COFFEE
KÉMIA¦CHEMISTRY
KONYHA¦KITCHEN
KÖNYVTÁR¦LIBRARY
LABOR – GALÉRIA¦LAB – GALLERY
LEVES: PARADICSOM¦SOUP: TOMATO
MA: TÖRTÉNELEM¦TODAY: HISTORY
MAI MENÜ¦TODAY'S MENU
MATEK¦MATH
MEG-, EL-, FEL-, LE-¦UN-, RE-, DIS-, PRE-
MOSS KEZET!¦WASH YOUR HANDS!
NAPRENDSZER¦SOLAR SYSTEM
NASI¦SNACKS
NE FUSS A FOLYOSÓN¦NO RUNNING IN THE HALLWAY
NUKLEÁRIS SUGÁR-¦NUCLEAR RADIATION
FERTŐZŐ ANYAG¦HAZARD
NYELVTAN¦GRAMMAR
OLVASS!¦READ!
PERIÓDUSOS RENDSZER¦PERIODIC TABLE
PORTA¦FRONT DESK
RAJZTEREM¦ART ROOM
SZÁMÍTÓGÉPTEREM¦COMPUTER ROOM
SZAVALÓVERSENY¦POETRY CONTEST
SZERTÁR¦STOREROOM
SZORZÓTÁBLA 7-ES¦TIMES TABLE 7
TANÁRI¦STAFF ROOM
TÉMAZÁRÓ PÉNTEKEN!¦BIG TEST ON FRIDAY!
TISZTASÁG¦CLEANLINESS
TORNATEREM¦GYM
TŰZOLTÓ¦FIRE EXTINGUISHER
ÜGYELETES: ...¦ON DUTY: ...
VENDÉG¦GUEST
VÉSZKIJÁRAT¦EMERGENCY EXIT
BIO-MINTA // NE NYISD KI¦BIO SAMPLE // DO NOT OPEN
MIKROFON ENGEDÉLYEZÉSE¦ALLOW MICROPHONE
VR INDÍTÁSA¦START VR
JÁTSSZ PC-N¦PLAY ON PC
PÁLYA + MODELL SZERKESZTŐ (PC)¦MAP + MODEL EDITOR (PC)
SZERKESZTŐ¦EDITOR
Pálya szerkesztő¦Map editor
Modell készítő¦Model maker
Mozgatás (G)¦Move (G)
Forgatás (R)¦Rotate (R)
Méretezés / nyújtás (T)¦Scale / stretch (T)
Rácsra igazítás¦Snap to grid
Szimmetria (modell készítőben: tükrözve rakja le)¦Symmetry (in the model maker: places a mirrored copy)
✥ Mozgat¦✥ Move
⟳ Forgat¦⟳ Rotate
⤢ Méretez¦⤢ Scale
▦ Rács¦▦ Grid
⇋ Szimmetria¦⇋ Symmetry
Visszavonás (Ctrl+Z)¦Undo (Ctrl+Z)
Újra (Ctrl+Y)¦Redo (Ctrl+Y)
Új, üres pálya¦New, empty map
Exportált fájl megnyitása¦Open an exported file
Megnyitás¦Open
Kép készítése a nézetről (PNG)¦Take a picture of the view (PNG)
📷 Kép¦📷 Picture
Letölti a pályát és a modelleket egy fájlba. Ezt küldd el, és beteszem a játékba.¦Downloads the map and the models into one file. Send it and it can be put into the game.
⬇ EXPORTÁLÁS¦⬇ EXPORT
EXPORTÁLÁS¦EXPORT
Modell neve¦Model name
elmentve. A pálya szerkesztőben a ⭐ fülön találod.¦saved. Find it on the ⭐ tab of the map editor.
, hogy befesd · a színt és az anyagot jobb oldalt választod¦to paint it · choose the color and material on the right
Ecset BE: kattints az alkatrészekre¦Brush ON: click the parts
Ecset KI (kattints: bekapcsol)¦Brush OFF (click to turn on)
Mindet befest¦Paint all
🖌 Fal anyag ecset¦🖌 Wall material brush
Ecset BE: kattints egy falra¦Brush ON: click a wall
Ecset KI¦Brush OFF
Hely X Y Z¦Position X Y Z
Megnyitva:¦Opened:
Szerkeszt¦Edit
🧱 Nyújtható elem: külön állítható a hossz, magasság és vastagság.¦🧱 Stretchable part: length, height and thickness can be set separately.
📦 Egyben nagyítható elem.¦📦 This part scales as a whole.
A második sorban ENTER-rel új sort kezdhetsz.¦Press ENTER to start a new line.
Ha be van pipálva: a pályán külön nyújtható szélességben, magasságban, mélységben. Ha nincs: csak egyben nagyítható.¦If checked: it can be stretched in width, height and depth on the map. If not: it only scales as a whole.
Még nincs saját modelled. Kattints fent a 🧩 gombra, rakj össze egyet, és mentsd el a könyvtárba.¦You have no models yet. Click the 🧩 button above, build one, and save it to the library.
🧽 Radír¦🧽 Eraser
Kattints vagy húzd az egeret a falon / padlón / tárgyon. Forgatás: jobb gombbal húzva.¦Click or drag the mouse on a wall / floor / object. Rotate: drag with the right button.
Lerakás:¦Placing:
válassz bal oldalt, aztán kattints a pályára (SHIFT + kattintás: többet is lerak).¦choose on the left, then click on the map (SHIFT + click: place more).
lerakás közben: elforgatja.¦while placing: rotates it.
Kijelölés:¦Selecting:
kattints egy tárgyra.¦click an object.
Mozgatás / forgatás / méretezés:¦Move / rotate / scale:
a nyilakkal (G / R / T).¦with the arrows (G / R / T).
Kamera:¦Camera:
bal gomb húzva = forgatás, jobb gomb = eltolás, görgő = zoom,¦drag left button = rotate, right button = pan, wheel = zoom,
= repülés.¦= fly.
🧱 Nyújtható elemek¦🧱 Stretchable parts
(fal, padló, rámpa...): külön állítható a hossz, magasság, vastagság.¦(wall, floor, ramp...): length, height, thickness can be set separately.
Többi tárgy:¦Other objects:
csak egyben nagyítható.¦scale only as a whole.
🖌 Festés:¦🖌 Painting:
vér, kosz, penész a falakra.¦blood, dirt, mold on the walls.
Minden automatikusan mentődik a böngészőbe. Ha kész, nyomd meg az¦Everything is saved in the browser automatically. When done, press the
gombot, és küldd el a fájlt.¦button and send the file.
Saját modellek¦My models
Anyag és szín¦Material and color
Szöveg¦Text
💾 Modell mentése¦💾 Save model
🖌 Festés¦🖌 Painting
Nyújtható (vastagítható) elem legyen a pályán¦Make it a stretchable part on the map
Alkatrész:¦Part:
alkatrészre¦part
Átmérő¦Diameter
Bal gomb: kijelölés / kamera forgatás · Jobb gomb: eltolás · Görgő: zoom · WASD QE: repülés · G/R/T: mozgat/forgat/méretez · Del: törlés · Ctrl+D: másolat · Ctrl+Z: vissza · F: odanéz¦Left button: select / rotate camera · Right button: pan · Wheel: zoom · WASD QE: fly · G/R/T: move/rotate/scale · Del: delete · Ctrl+D: copy · Ctrl+Z: undo · F: look at
ECSET: kattints egy¦BRUSH: click a
Elmentve a böngészőbe. Fájlba: EXPORTÁLÁS¦Saved in the browser. To a file: EXPORT
Előbb rakj össze valamit a talapzaton!¦Build something on the stand first!
Ezt a fájlt nem tudom megnyitni:¦Can't open this file:
falra / padlóra (nyújtható elemre)¦wall / floor (stretchable part)
FESTÉS: kattints vagy húzd az egeret a felületen · jobb gomb húzva: kamera · jobb klikk: kilépés¦PAINTING: click or drag on the surface · drag right button: camera · right click: exit
Forgatás °¦Rotation °
Hiányzó modell¦Missing model
Hossz¦Length
LERAKÁS: kattints · SHIFT+kattintás: többet rak le · R: forgatás · jobb klikk / ESC: mégse¦PLACING: click · SHIFT+click: place more · R: rotate · right click / ESC: cancel
Letöltve! Ezt a .json fájlt küldd el.¦Downloaded! Send this .json file.
Magasság¦Height
Másolat (Ctrl+D)¦Copy (Ctrl+D)
Mélység¦Depth
Mentés (felülírja)¦Save (overwrites)
Mentés a könyvtárba¦Save to library
Mentés újként¦Save as new
Méret¦Size
Modell¦Model
Nem sikerült menteni a böngészőbe (túl nagy?) – exportáld fájlba!¦Could not save in the browser (too big?) – export it to a file!
nem szerkesztő fájl¦not an editor file
RADÍR: kattints / húzd a matricákon · jobb klikk: kilépés¦ERASER: click / drag on the stickers · right click: exit
Szélesség¦Width
Törlés (Del)¦Delete (Del)
Törlöd a(z)¦Delete
modellt? A pályáról is eltűnik.¦model? It also disappears from the map.
Új modellt kezdesz? A mostani talapzatot kiüríti (a könyvtárba mentett modellek megmaradnak).¦Start a new model? This clears the stand (models saved in the library stay).
Új, üres pályát kezdesz? (A saját modelljeid megmaradnak. Ha kell a mostani pálya, előbb exportáld!)¦Start a new, empty map? (Your models stay. If you need the current map, export it first!)
Új modell¦New model
Újra¦Redo
Új¦New
Vastagság¦Thickness
Visszavonva¦Undone
Ablakok¦Windows
Íves ablak¦Arched window
Kerek ablak¦Round window
Rácsos ablak¦Barred window
Ablak¦Window
Ajtó kerettel¦Door with frame
Biztonsági ajtó¦Security door
Boltíves ajtó¦Arched door
Rácsos ajtó¦Barred door
Ajtók¦Doors
Ajtó¦Door
Alap formák¦Basic shapes
Antenna¦Antenna
Bástya perem¦Battlement
Beton fal¦Concrete wall
Bútorok, tárgyak¦Furniture, objects
Csempe padló¦Tile floor
Csíkos szegély¦Striped edge
Csonka kúp¦Cut cone
Cső könyök¦Pipe elbow
T cső¦T pipe
Csövek, gépek¦Pipes, machines
Cső¦Pipe
Díszek¦Decorations
Ék¦Wedge
Építés (nyújtható)¦Building (stretchable)
Fa deszka¦Wooden board
Félgömb¦Half sphere
Fém emelvény¦Metal platform
Fémlemez¦Metal sheet
Fényes¦Shiny
Festés (vér, kosz)¦Painting (blood, dirt)
Fogaskerék¦Gear
Gépház¦Machine housing
Gerenda¦Beam
Nyomógomb¦Push button
Gomb¦Button
Gömb¦Sphere
Gyógyszeres láda helye¦Medicine crate spot
Gyógyszeres láda¦Medicine crate
Gyűrű¦Ring
Hagymakupola¦Onion dome
Háromszög hasáb¦Triangle prism
Hasáb (bármire)¦Box (for anything)
Hatszög¦Hexagon
Henger¦Cylinder
Hordó forma¦Barrel shape
Vegyszeres hordó¦Chemical barrel
Hullámlemez¦Corrugated sheet
Iratszekrény (nyitott fiók)¦File cabinet (open drawer)
ÍRD IDE A SZÖVEGET¦TYPE THE TEXT HERE
Íróasztal + monitor¦Desk + monitor
Játékos kezdőpont¦Player start point
Szörny kezdőpont¦Monster start point
Kezdőpontok¦Start points
Kábel a földön¦Cable on the floor
Kábel¦Cable
Kapszula¦Capsule
Karmolás¦Claw marks
Kémcső¦Test tube
Kémény¦Chimney
Kémlelő¦Peephole
Kerék¦Wheel
Kijelző¦Display
Lekerekített kocka¦Rounded cube
Kocka¦Cube
Kockás csempe¦Checkered tile
Korlát¦Railing
Koszos vakolat¦Dirty plaster
Kosz¦Dirt
Kúptető¦Cone roof
Kupola¦Dome
Kúp¦Cone
Labor asztal¦Lab table
Labor¦Lab
Magas láda¦Tall crate
Láda B-SZINT¦Crate LEVEL B
Láda (B-SZINT)¦Crate (LEVEL B)
Láda¦Crate
Mennyezeti lámpa¦Ceiling lamp
Piros riasztó lámpa¦Red alarm lamp
Lámpák, gépek¦Lamps, machines
Lámpa¦Lamp
Lapos tető¦Flat roof
Tábla lap¦Sign board
Lap¦Plate
Lépcsős tető¦Stepped roof
Lépcső¦Stairs
Létra¦Ladder
Lila vegyszer¦Purple chemical
Sárga vegyszer¦Yellow chemical
Zöld vegyszer¦Green chemical
Lombik¦Flask
Márvány¦Marble
Matt¦Matte
Minta tartály¦Sample tank
Nedves csík¦Wet streak
Nyeregtető¦Gable roof
Nyolcszög¦Octagon
Oszlop (csíkos talp)¦Pillar (striped base)
Padló¦Floor
Szakadt papír¦Torn paper
Véres papír¦Bloody paper
Papír¦Paper
Penész¦Mold
Pikkely¦Scales
Piramistető¦Pyramid roof
Piramis¦Pyramid
Pirula¦Pill
Plafon¦Ceiling
Polc lombikokkal¦Shelf with flasks
Rácsfal¦Grid wall
Rács¦Grate
Rámpa¦Ramp
Redőny¦Shutter
Rozsdás szelep¦Rusty valve
Rozsdás¦Rusty
Saját szöveg tábla¦Custom text sign
Sárga-fekete csík¦Yellow-black stripe
Számítógép szekrény¦Computer cabinet
Szarv¦Horn
Szegecs¦Rivet
Szelep¦Valve
Szellőző¦Vent
Szétszórt papírok¦Scattered papers
Szövet¦Fabric
Táblák¦Signs
Tartály¦Tank
Tégla¦Brick
Tetők¦Roofs
Tócsa¦Puddle
Toronytető¦Tower roof
Tüske¦Spike
Üvegfal¦Glass wall
Üveg¦Glass
Fal¦Wall
Ventilátor¦Fan
Vér fröccs¦Blood splatter
Vér kenet¦Blood smear
Véres kéznyom¦Bloody handprint
VESZÉLY – Biológiai¦DANGER – Biological
VESZÉLY – Nukleáris¦DANGER – Nuclear
Veszély jel¦Danger sign
Világít¦Glows
Vonszolás nyom¦Drag marks
Zászló¦Flag
Zöld felirat (LAB LOBBY)¦Green sign (LAB LOBBY)
igen¦yes
hely¦slots
nem¦no
NINCS RAJTAD SEMMI¦YOU ARE NOT WEARING ANYTHING
ÉS¦AND
VAGY¦OR
VAN¦IS
NINCS¦NONE
PONT¦POINTS
GOMB¦BUTTON
`;
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const dict = new Map();
  for (const l of D.split('\n')) { const i = l.indexOf('¦'); if (i > 0) dict.set(norm(l.slice(0, i)), l.slice(i + 1)); }
  const esc = s => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&').replace(/ /g, '\\s+');
  const isL = c => /[\p{L}\p{N}]/u.test(c);
  const keys = [...dict.keys()].sort((a, b) => b.length - a.length);
  const re = new RegExp(keys.map(k => (isL(k[0]) ? '(?<![\\p{L}])' : '') + esc(k) + (isL(k[k.length - 1]) ? '(?![\\p{L}])' : '')).join('|'), 'gu');
  const cache = new Map(), hun = /[áéíóöőúüűÁÉÍÓÖŐÚÜŰ]/;
  const line = s => {
    const n = norm(s); if (!n) return s;
    const e = dict.get(n); if (e != null) return s.match(/^\s*/)[0] + e + s.match(/\s*$/)[0];
    return s.replace(re, m => { const k = dict.get(norm(m)); return k == null ? m : k; });
  };
  // a játékosok neve sosem fordul le
  window.tr = v => {
    if (typeof v !== 'string') return v;
    if (v.length < 2 || !/\p{L}/u.test(v)) return v;
    let nm = [], s = v, hid = null; try { nm = window.trNames(); } catch (e) { }      // induláskor még nincsenek játékosok
    for (const n of nm) if (n && n.length > 1 && s.includes(n) && dictHit(n)) { (hid = hid || []).push(n); s = s.split(n).join('\uE000' + String.fromCharCode(0xE100 + hid.length - 1) + '\uE000'); }
    let r = cache.get(s);
    if (r === undefined) { r = dict.has(norm(s)) ? line(s) : s.split('\n').map(line).join('\n'); if (cache.size > 4000) cache.clear(); cache.set(s, r); if (hun.test(r)) window.trMiss.add(r); }
    if (hid) hid.forEach((n, i) => { r = r.split('\uE000' + String.fromCharCode(0xE100 + i) + '\uE000').join(n); });
    return r;
  };
  const hits = new Map();
  function dictHit(n) { let h = hits.get(n); if (h === undefined) { re.lastIndex = 0; h = re.test(n); re.lastIndex = 0; if (hits.size > 500) hits.clear(); hits.set(n, h); } return h; }

  // minden vászonra írt szöveg (táblák, képernyők, feliratok); ha az angol jóval hosszabb, összébb húzzuk, hogy elférjen
  for (const C of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
    if (!C) continue; const P = C.prototype, mt = P.measureText;
    P.measureText = function (t) { return mt.call(this, window.tr(String(t))); };
    for (const f of ['fillText', 'strokeText']) {
      const o = P[f];
      P[f] = function (t, x, y, mw) {
        t = String(t); const e = window.tr(t);
        if (mw == null && e !== t && e.length > t.length) { const px = +(/(\d+(?:\.\d+)?)px/.exec(this.font) || [0, 20])[1]; mw = Math.max(mt.call(this, t).width * 1.12, px * 3.4); if (mt.call(this, e).width <= mw) mw = null; }
        return mw == null ? o.call(this, e, x, y) : o.call(this, e, x, y, mw);
      };
    }
  }

  // a weboldal szövegei
  const HELP = `CLICK the picture: mouse = look
A / D = row with the LEFT / RIGHT arm (one press = the arm reaches down, pulls back, returns; hold to keep going)   S = back
SPACE = big jump   W+SPACE = big jumps forward   (W alone does nothing)
Q + mouse = LEFT hand   E + mouse = RIGHT hand   Q+E = both
  (mouse forward/back = hand forward/back, SHIFT+mouse or WHEEL = up/down)
R = arms stretched out / pulled in (slowly down / up)
LEFT CLICK = trigger   RIGHT CLICK = grip + grab as monster / punch as monkey (knocks the monster out)
MONSTER: hold RIGHT CLICK = hold the player   meanwhile LEFT CLICK = slam into the wall   release = throw where you look
C = "a"/"x" button   B = eat a pill
X = pick up item (SAND BOX pillar / floor), revolver, tear off head/arm (as monster), button, chest
H = headlamp down / up (pick it up from the SAND BOX items)
G = drop the item in your hand   LEFT CLICK = use item (shoot, swing, fuse)
Y = item in hand onto your LEFT WRIST (shotgun and sword onto your BACK; empty hand Y = take it off)   F = a new copy from your wrist / back into your hand
V = pump the shotgun / hunting rifle (needed before every shot)   RIGHT CLICK with a scoped rifle = zoom
F = pill from the crate / (russian roulette) revolver to your head
1/2/3 = paper / scissors / rock
ROULETTE: ARROWS = choose item / card / glass   LEFT CLICK = use / mark / take the dart from the table, then throw   ENTER = play the cards   X = red button   F = shotgun / revolver
ALT at the machine = type on the monitor (SETTINGS: ARROWS = volume)   ESC = exit
STORAGE AND SAFE ZONE: X = put what you hold into the machine / press / table / chest   LEFT CLICK or X = choose on the board
N = backpack (with laser)   T = load from an ammo box   Y = patch, pack on / off, weapon on yourself, item into the pack on your back
GLOW STICK: G = drop it (you see it through walls, others don't)   LEFT CLICK = change color
HAMMER + WOOD PIECE: the blue board shows where it goes, LEFT CLICK = nail it   AXE = remove it
PICKAXE (3 iron + 2 sticks): smash the blue-outlined iron scrap with it = iron pieces
Z = take off everything you wear   VR: your watch is on your right wrist (secret lab)
K = hide help`;
  const last = new WeakMap(), skip = /^(SCRIPT|STYLE|TEXTAREA)$/;
  const node = n => { if (n.nodeType === 3) { const p = n.parentNode; if (!p || skip.test(p.nodeName) || last.get(n) === n.data) return; const r = window.tr(n.data); last.set(n, r); if (r !== n.data) n.data = r; } else if (n.nodeType === 1 && !skip.test(n.nodeName)) { attrs(n); for (const c of [...n.childNodes]) node(c); } };
  const attrs = n => { for (const a of ['title', 'placeholder']) { const v = n.getAttribute(a); if (v) { const r = window.tr(v); if (r !== v) n.setAttribute(a, r); } } };
  const ph = document.getElementById('pcHelp'); if (ph) ph.textContent = HELP;
  node(document.body);
  new MutationObserver(L => { for (const m of L) { if (m.type === 'characterData') node(m.target); else if (m.type === 'attributes') attrs(m.target); else for (const n of m.addedNodes) node(n); } }).observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
  for (const f of ['confirm', 'alert']) { const o = window[f].bind(window); window[f] = m => o(window.tr(String(m))); }
  window.LAB_HELP_EN = `CLICK the picture: mouse = look
W A S D = move   SPACE = jump   SHIFT = faster
E or CTRL = pick up item (also from an open chest)   Q = open chest
E / X / RIGHT CLICK = button, door, crafting table
LEFT CLICK = shoot / use (empty hand: right finger)   C = left finger
F = weapon onto your arm / back, back into your hand (roulette: turn it towards yourself)
B = backpack   G = drop   R = reload the weapon
ALT = machine, board or crafting table with the cursor (ALT again = exit)
RIGHT CLICK = punch / scope / grab as monster
HAMMER + WOOD PIECE: the blue board shows where it goes, LEFT CLICK = nail it   AXE = remove it
PICKAXE (3 iron + 2 sticks): smash the blue-outlined iron scrap with it = iron pieces
H = headlamp down / up   Z = take off everything you wear (into your hands, if full: onto the floor)
SECRET LAB: bottom right corner shows your money, health and when you bleed out
1 2 3 = paper, scissors, rock   ARROWS, ENTER = roulette
K = hide help`;
})();
