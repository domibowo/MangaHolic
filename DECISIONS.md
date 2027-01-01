# DECISIONS.md — Mangaholic

Log keputusan teknis: apa yang diputuskan, kenapa, alternatif apa yang
dipertimbangkan, dan trade-off yang diterima. Entry baru ditambah tiap kali
ada keputusan dengan trade-off nyata (bukan sekadar pilihan trivial) —
ditulis di sini, bukan cuma di commit message. Urutan kronologis, entry
terbaru di bawah.

---

## 001 — Proxy Cloudflare Worker untuk MangaDex API (bukan direct fetch)

**Tanggal:** 2026-09-11
**Status:** Diterapkan (proxy sudah live)

**Konteks:** MangaDex diblokir oleh ISP di Indonesia lewat DNS blocking sejak
November 2024. Direct fetch dari device pengguna di Indonesia ke
`api.mangadex.org` akan gagal resolve DNS-nya, membuat fitur browse/baca
manga tidak bisa dipakai oleh target user utama app ini.

**Keputusan:** Semua request ke MangaDex API dari app di-route lewat
Cloudflare Worker (`mangadex-proxy`, repo terpisah di
`../mangadex-proxy`), live di
`https://mangadex-proxy.mangaholic.workers.dev`. Worker forward request ke
MangaDex API asli dan meneruskan response balik ke app.

**Alternatif yang dipertimbangkan:**
- *DNS-over-HTTPS custom di app* — tidak menyelesaikan masalah kalau
  blocking di level lebih dari DNS (deep packet inspection/IP block), dan
  menambah kompleksitas di client untuk masalah yang lebih tepat diselesaikan
  di server.
- *VPN/proxy pihak ketiga* — di luar kendali, tidak reliable untuk app
  publik, ketergantungan pada layanan yang bisa berubah/mati kapan saja.

**Trade-off yang diterima:** app sekarang punya dependency ke infrastruktur
tambahan (Cloudflare Worker) yang perlu di-maintain terpisah dari app —
kalau worker down, seluruh fitur manga ikut down. Diterima karena
alternatifnya (direct fetch) sudah pasti gagal total untuk user di
Indonesia, jadi bukan trade-off opsional.

**Update 2026-09-14 (Milestone 5):** ternyata blocking ISP tidak cuma di
`api.mangadex.org` — `uploads.mangadex.org` (CDN cover image) juga
di-DNS-hijack (diverifikasi lewat `curl -v`: TLS handshake gagal, IP yang
di-resolve bukan IP Cloudflare asli). Cakupan proxy yang dibutuhkan lebih
luas dari perkiraan awal — bukan cuma endpoint JSON API, tapi juga asset
image. **Sudah diperbaiki** (dengan izin eksplisit untuk mengubah repo
`mangadex-proxy`, di luar aturan default sesi ini): route
`GET /covers/:mangaId/:fileName` ditambahkan sebagai passthrough biner ke
`uploads.mangadex.org`, cache 7 hari `immutable`. Di-deploy ke produksi
(`wrangler deploy`) dan diverifikasi lewat curl (JPEG valid) & di app
(cover tampil di grid Browse). `buildCoverUrl()` di app diarahkan ke
proxy lewat konstanta `MANGADEX_PROXY_BASE_URL` (`src/api/config.ts`).
Detail lengkap di [TODO.md § Kebutuhan proxy](./TODO.md#kebutuhan-proxy-dicatat-dikerjakan-di-repo-mangadex-proxy).

---

## 002 — React Native CLI (bare) dipilih daripada Expo

**Tanggal:** 2026-09-11
**Status:** Diterapkan (project sudah di-scaffold dengan RN CLI)

**Konteks:** Perlu pilih base tooling React Native untuk project portofolio.
Developer belum comfortable klaim Expo sebagai skill, jadi pemilihan tidak
boleh berdasar kebiasaan/default tanpa alasan konkret.

**Keputusan:** React Native CLI (bare workflow). Detail trade-off lengkap
ada di [AGENTS.md §1](./AGENTS.md#1-react-native-cli-vs-expo--keputusan).

**Ringkasan alasan:** signal portofolio untuk kapabilitas native-level
(gradle, CocoaPods, linking manual) lebih relevan untuk role mid-senior RN;
menghindari klaim skill Expo yang belum solid; kontrol penuh untuk
optimasi native di reader manga (image-heavy).

**Trade-off yang diterima:** setup awal lebih berat (Xcode & Android
Studio harus terkonfigurasi), upgrade versi RN manual (tidak ada
`expo upgrade`).

---

## 003 — AniList dipilih daripada Jikan untuk metadata anime & jadwal tayang

**Tanggal:** 2026-09-11
**Status:** Diterapkan di rencana (implementasi di Milestone 1, TODO.md)

**Konteks:** Butuh sumber data anime metadata + jadwal tayang untuk fitur
browse anime & tracking. Dua kandidat utama: AniList API (GraphQL, resmi)
dan Jikan (REST, unofficial wrapper di atas data MyAnimeList).

**Keputusan:** AniList GraphQL API.

**Alasan:**
- **Reliabilitas & rate limit** — AniList adalah API resmi milik AniList
  dengan rate limit yang jelas didokumentasikan (~90 req/menit) dan uptime
  yang predictable. Jikan adalah proyek open-source pihak ketiga yang
  scraping/wrap data MyAnimeList — historically punya isu downtime dan rate
  limit lebih ketat (~1 req/detik), berisiko untuk UX browse/search yang
  perlu banyak request singkat.
- **Endpoint jadwal tayang** — AniList punya query `AiringSchedule` yang
  didesain spesifik untuk kebutuhan "kapan episode berikutnya tayang",
  cocok langsung untuk fitur jadwal tayang MVP. Jikan tidak punya endpoint
  setara yang sekuat ini.
- **Portofolio signal** — AniList pakai GraphQL, jadi implementasi ini
  sekaligus menunjukkan kemampuan kerja dengan GraphQL client di RN
  (query design, fragment, variables) — skill tambahan yang tidak didapat
  kalau pakai REST API biasa.
- **Tidak butuh auth** untuk query publik (search, detail, schedule), jadi
  tidak menambah kompleksitas auth ke MVP yang memang belum butuh backend.

**Trade-off yang diterima:** basis data AniList berbeda dari MyAnimeList
(rating, genre tagging, community score bisa sedikit berbeda) — user
Indonesia yang lebih familiar dengan MAL mungkin merasa data "kurang
familiar" dibanding kalau pakai Jikan/MAL. Diterima karena reliabilitas API
lebih penting untuk MVP yang perlu jalan stabil, dan datanya tetap
anime yang sama (hanya sumber metadata beda platform).

---

## 004 — NativeWind, lucide-react-native, RTK Query sebagai basis
styling/icon/data-fetching

**Tanggal:** 2026-09-11
**Status:** Diterapkan di rencana (instalasi di Milestone 0, TODO.md)

**Konteks:** Perlu basis styling, icon set, dan data-fetching/caching layer
yang konsisten sebelum mulai kerja UI, ditentukan developer secara langsung.

**Keputusan:**
- **Styling:** NativeWind (Tailwind CSS untuk React Native). Design tokens
  dari sintesis DESIGN.md didefinisikan di `tailwind.config.js`, component
  styling pakai `className` — bukan `StyleSheet.create` manual.
- **Icon:** lucide-react-native (+ `react-native-svg` sebagai peer
  dependency).
- **Data fetching & caching:** Redux Toolkit Query (RTK Query). `api/`
  layer diimplementasi sebagai `createApi` slices (`mangadexApi`,
  `animeApi`) dengan `transformResponse` untuk memetakan response mentah ke
  domain type.

**Implikasi arsitektur:** RTK Query butuh Redux store, jadi state
management project ini otomatis jadi Redux Toolkit (bukan Zustand/Context
API/library lain) — bukan pilihan terpisah, melainkan konsekuensi langsung
dari memilih RTK Query. Local persisted state (bookmark manga, tracking
status anime) jadi Redux slice biasa (`librarySlice`) yang hidup di store
yang sama, lihat entry 005 untuk storage adapter-nya. Detail folder &
ownership: lihat [AGENTS.md §2–4](./AGENTS.md#2-arsitektur--gambaran-umum).

**Trade-off yang diterima:** NativeWind menambah langkah konfigurasi build
(babel plugin, metro config) yang bisa jadi sumber error saat upgrade RN
versi baru — diterima karena utility-first styling jauh mempercepat
iterasi UI dibanding `StyleSheet.create` manual per component. RTK Query
menambah boilerplate awal (setup store, provider) dibanding
`fetch`+`useState` sederhana — diterima karena auto-caching, loading/error
state otomatis, dan cache invalidation sangat mengurangi state management
manual yang berulang di tiap screen.

---

## 005 — react-native-mmkv + redux-persist untuk local persisted state

**Tanggal:** 2026-09-11
**Status:** Diterapkan di rencana (instalasi di Milestone 0, TODO.md)

**Konteks:** Bookmark manga & tracking status anime (entry 004) perlu
persist di local storage. Dua kandidat storage adapter untuk
`redux-persist`: `react-native-mmkv` vs
`@react-native-async-storage/async-storage`.

**Keputusan:** react-native-mmkv.

**Alasan:** native module synchronous, jauh lebih cepat dibanding
AsyncStorage yang async dan berbasis file I/O. Project sudah bare React
Native CLI (lihat entry 002), jadi linking native module bukan hambatan
tambahan — justru selaras dengan alasan memilih RN CLI (kontrol native
penuh).

**Trade-off yang diterima:** AsyncStorage lebih umum dipakai & lebih banyak
contoh/tutorial di ekosistem RN, jadi MMKV sedikit menambah kurva belajar
di awal. Diterima karena data yang disimpan kecil dan sederhana (list
bookmark/tracking), jadi risiko kompleksitas MMKV rendah, sementara
keuntungan performa & signal familiaritas dengan native storage module
tetap didapat.

---

## 006 — Fitur anime ditunda, fokus MVP awal hanya manga

**Tanggal:** 2026-09-11
**Status:** Diterapkan (scope MVP dipersempit — lihat TODO.md bagian
Deferred)

**Konteks:** Setelah AniList dipilih sebagai sumber data anime (entry 003),
developer menilai beban implementasi + risiko rate limit untuk fitur anime
(browse, jadwal tayang, tracking) terlalu berat untuk dikerjakan bersamaan
dengan fitur manga di tahap awal. Manga adalah fitur inti (baca chapter
lewat proxy MangaDex, entry 001) dan lebih kompleks dari sisi teknis
(reader page-by-page/continuous scroll) — lebih baik solid dulu sebelum
menambah domain data kedua.

**Keputusan:** Semua pekerjaan terkait anime (`animeApi`, tab navigasi
Anime, screen browse/detail/jadwal, tracking status) dipindah ke bagian
"Deferred" di TODO.md, di luar urutan milestone utama. Milestone 0–5 fokus
100% ke manga: setup, data layer manga, navigasi (tab Manga + Library
saja), UI manga, personal library (bookmark manga saja).

**Ini bukan pembatalan keputusan entry 003** — AniList tetap pilihan yang
akan dipakai kalau/ketika fitur anime dilanjutkan. Yang berubah hanya
urutan pengerjaan, bukan pilihan teknis.

**Kondisi untuk dilanjutkan:** setelah fitur manga (Milestone 0–5 di
TODO.md) selesai dan stabil, re-evaluasi apakah fitur anime dikerjakan
sebagai lanjutan langsung atau tetap backlog — catat keputusan lanjutan
itu sebagai entry baru di sini, jangan diam-diam dikerjakan tanpa update
dokumen.

**Trade-off yang diterima:** scope MVP yang bisa didemokan lebih sempit
(hanya manga) dalam jangka pendek — diterima karena portofolio yang
menunjukkan satu fitur (reader manga) benar-benar solid lebih kuat
daripada dua fitur setengah jadi.

---

## 007 — Navigasi 3 tab (Browse, Search, Library) tanpa header global

**Tanggal:** 2026-09-13
**Status:** Diterapkan di rencana (implementasi di Milestone 3, TODO.md)

**Konteks:** Rencana awal (entry sebelumnya) menempatkan search sebagai
bagian dari Browse screen, dengan 2 tab (Manga, Library). Diputuskan untuk
memisahkan Search jadi tab tersendiri, dan menegaskan aturan navigasi:
tidak ada header global/tradisional di seluruh app.

**Keputusan:**
- Bottom tab: **Browse, Search, Library** (3 tab, bukan 2) — Search
  dapat ruang penuh untuk fokus-nya sendiri (input auto-focus, hasil full
  screen) alih-alih berbagi ruang dengan grid Browse.
- **Tidak ada top nav-bar seragam** di semua screen (pola React
  Navigation default: `headerShown: false` di seluruh stack). Setiap
  screen mendefinisikan header kontekstualnya sendiri — detail lengkap
  di [DESIGN.md § Navigasi](./DESIGN.md).
- MangaDetail & Reader diakses via push dari stack tab masing-masing,
  bukan tab tersendiri (kontennya full-screen, sementara).

**Alasan:** konten manga/anime (cover, halaman chapter) paling diuntungkan
dari ruang layar maksimal. Header generik React Navigation (title tengah +
back kiri, tinggi tetap di semua screen) adalah chrome yang tidak perlu di
Browse (judul cukup inline), tidak perlu di Search (search bar sendiri
sudah jadi "header"), dan aktif merusak pengalaman di Reader (harus
minimal/hilang saat membaca) serta MangaDetail (butuh hero cover besar,
bukan title bar kecil).

**Trade-off yang diterima:** setiap screen butuh implementasi header
sendiri (lebih banyak kode dibanding pakai `Stack.Screen options={{title}}`
bawaan), dan konsistensi visual antar-header harus dijaga manual lewat
DESIGN.md, bukan otomatis dari satu komponen header React Navigation.
Diterima karena kontrol visual penuh ini yang memungkinkan pola
collapsible header di MangaDetail dan chrome-less Reader — keduanya tidak
bisa dicapai dengan header bawaan.

---

## 008 — Reactotron untuk debugging API & state (dev-only)

**Tanggal:** 2026-09-14
**Status:** Diterapkan

**Konteks:** Sebelum mulai Milestone 4, dibutuhkan cara inspeksi request
`mangadexApi` (RTK Query) dan perubahan Redux state (termasuk MMKV-persisted
`library`) tanpa `console.log` manual — terutama karena data layer sudah
lumayan kompleks (title-fallback, externalUrl, at-home/server token) dan
akan makin banyak dipakai di Milestone 5–9.

**Keputusan:** pasang `reactotron-react-native` + `reactotron-redux`
sebagai **devDependencies** saja:
- `src/config/ReactotronConfig.ts` — konfigurasi Reactotron (`.useReactNative()`
  untuk network monitoring otomatis atas `fetch`/XHR yang dipakai
  `fetchBaseQuery`, plus plugin `reactotronRedux()`).
- Diimpor lewat `require()` yang dibungkus `if (__DEV__)` di `index.js`
  (inisialisasi sedini mungkin) — bukan `import` statis, supaya bundler
  tidak menariknya ke build release sama sekali.
- `src/store/index.ts` menambahkan `reactotronRedux().createEnhancer()`
  ke `enhancers` Redux store, juga di-guard `__DEV__ && NODE_ENV !== 'test'`
  (Jest tidak punya `XMLHttpRequest` global yang dibutuhkan interceptor
  networking Reactotron).

**Alasan:** dibanding Flipper (lebih berat setup-nya untuk RN versi baru,
New Architecture masih belum semua plugin kompatibel) atau
`console.log`/React Native DevTools manual, Reactotron memberi: log network
request/response RTK Query otomatis (tanpa ubah kode api layer sama
sekali), timeline Redux action + state diff, dan tidak nempel ke bundle
produksi karena ada di `devDependencies` dan di-guard `__DEV__`.

**Trade-off yang diterima:** butuh Reactotron desktop app terpisah untuk
benar-benar melihat log (kalau app-nya tidak jalan, RN cuma retry koneksi
websocket diam-diam di background — tidak crash, sudah diverifikasi jalan
normal di emulator tanpa Reactotron app terbuka). Juga menambah sedikit
percabangan `__DEV__`/`NODE_ENV` di `store/index.ts` yang harus tetap
dijaga saat refactor store nanti.

---

## 009 — Font custom per-weight sebagai family terpisah (bukan satu family + fontWeight)

**Tanggal:** 2026-09-14
**Status:** Diterapkan (Milestone 4)

**Konteks:** Saat bundling Fraunces & Inter sebagai font native (follow-up
Milestone 1), pola web biasa — satu `fontFamily: 'Inter'` lalu switch
tebal-tipis lewat CSS `font-weight` — **tidak berlaku** di React Native.
Font custom yang di-embed cuma merender pada weight aslinya; style
`fontWeight` di `<Text>` tidak mengubah rendering font custom (beda
dengan font sistem yang punya varian bold otomatis).

**Keputusan:** setiap weight Inter yang dipakai di DESIGN.md (400
Regular, 500 Medium, 600 SemiBold) di-bundle sebagai **file & nama
family terpisah** (`Inter-Regular.ttf`, `Inter-Medium.ttf`,
`Inter-SemiBold.ttf`), begitu juga Fraunces (cuma butuh 600 SemiBold
untuk heading). `tailwind.config.js` memetakan tiap file ke utility
sendiri: `font-sans` (Regular/400), `font-sans-medium` (500),
`font-sans-semibold` (600), `font-heading` (Fraunces SemiBold).

**Alasan:** ini satu-satunya cara embed-font custom render weight yang
benar secara konsisten di Android **dan** iOS tanpa bold sintetis yang
tidak akurat (beda hasil render antar platform kalau dipaksa pakai
`fontWeight` di atas satu family).

**Trade-off yang diterima:** kalau nanti ada tambahan weight baru
(mis. Inter Bold 700 untuk kebutuhan tertentu), harus fetch font file
baru + tambah entry `fontFamily` baru — bukan sekadar ubah
`fontWeight`. Konvensi ini harus diikuti developer berikutnya: **jangan**
pakai `font-semibold`/`font-bold` Tailwind bawaan di atas `font-sans`
untuk teks yang butuh tebal — selalu pakai `font-sans-medium` /
`font-sans-semibold` sesuai typography token yang dituju di DESIGN.md.

---

## 010 — Chapter `externalUrl` dibuka via WebView in-app + domain-lock navigasi

**Tanggal:** 2026-09-14
**Status:** Diterapkan (follow-up Milestone 8)

**Konteks:** Reader awalnya (Milestone 8) memakai `Linking.openURL` untuk
membuka chapter simulpub resmi (externalUrl terisi) di Chrome eksternal.
User minta chapter tetap terbaca di dalam app. Diganti ke
`react-native-webview` (`yarn add react-native-webview`, native module —
butuh `pod install` iOS + rebuild APK Android, bukan cuma reload JS).

**Temuan saat verifikasi:** situs pembaca resmi pihak ketiga (dicoba:
tappytoon.com, salah satu link `externalUrl` Solo Leveling) ternyata
mem-force-redirect ke situs spam (streaming bola Vietnam) begitu dibuka
di WebView. Diverifikasi ini **bukan bug WebView Mangaholic**: membuka
persis URL yang sama langsung di Chrome sistem emulator menghasilkan
redirect yang identik, sedangkan `curl` (tidak menjalankan JS) dari host
mendapat konten asli tanpa redirect sama sekali — kesimpulannya skrip
iklan di halaman itu men-deteksi user-agent/browser mobile lalu memaksa
navigasi ke domain lain, terlepas dari WebView in-app atau browser biasa.

**Keputusan:** tambahkan `onShouldStartLoadWithRequest` di komponen
`WebView` (`src/screens/Reader/index.tsx`) yang membandingkan hostname
tujuan navigasi terhadap base-domain (2 label terakhir) dari
`chapterMeta.externalUrl` — request ke domain lain (termasuk redirect
paksa dari skrip iklan) ditolak, WebView tetap di halaman awal. Ditambah
`setSupportMultipleWindows={false}` untuk mencegah popup window baru.

**Alasan:** ini mitigasi paling praktis tanpa perlu whitelist/blacklist
domain spam yang mustahil dijaga up-to-date secara manual — cukup
mengunci WebView tetap di domain yang memang dimaksud (domain dari
`externalUrl` yang dikembalikan MangaDex), apa pun skrip pihak ketiga
yang berjalan di dalamnya.

**Trade-off yang diterima:** kalau situs resmi tertentu memang butuh
redirect legit lintas-domain (mis. SSO login, CDN aset di subdomain
berbeda yang tidak match pola "2 label terakhir"), WebView akan
memblokirnya juga — belum ada allowlist granular per-situs. Diterima
untuk saat ini karena skenario utama (baca chapter tanpa login) tidak
butuh redirect lintas-domain sama sekali.

---

## 011 — Sort eksplisit di `mapAggregate` (bukan andalkan urutan `Object.values()`)

**Tanggal:** 2026-09-14
**Status:** Diterapkan (bugfix, dilaporkan user setelah Milestone 7)

**Konteks:** User melaporkan urutan chapter di MangaDetail tidak
konsisten untuk sebagian manga (mis. "My Dress-Up Darling"). Root cause:
`mapAggregate` (`src/api/mangadexMappers.ts`) memakai `Object.values()`
langsung atas objek `chapters`/`volumes` dari respons MangaDex tanpa
sorting eksplisit — mengandalkan urutan key objek JS apa adanya.

**Masalah teknisnya bukan di API MangaDex**, melainkan gotcha spec
ECMAScript: objek dengan key campuran integer-index (`"25"`, `"110"`)
dan non-integer-index (`"113.2"`, `"112.1"`) **tidak** diiterasi sesuai
urutan insersi — key integer-index selalu dipaksa muncul lebih dulu
secara ascending, baru diikuti key string lain sesuai urutan insersi
asli. MangaDex sudah mengirim chapter dalam urutan descending yang benar
di response JSON-nya; `Object.values()` di sisi app yang merusak urutan
itu untuk sub-grup chapter bulat vs desimal.

**Keputusan:** tambahkan helper `numericSortValue()` (parse `parseFloat`,
`NaN` → `-Infinity` supaya volume/chapter non-numerik seperti `"none"`
selalu di posisi terakhir) dan sort eksplisit `.sort()` descending untuk
`volume.chapters` maupun `raw.volumes`, tidak lagi bergantung pada urutan
key objek sama sekali.

**Alasan:** ini masalah struktural (bukan kasus per-manga) — potensi
muncul di **manga manapun** yang punya campuran chapter bulat & desimal
(chapter bonus/extra "113.1", "113.2" dst adalah pola umum MangaDex).
Fix di titik mapper tunggal (bukan di tiap consumer) supaya konsisten di
semua tempat yang memakai `AggregateVolume[]`.

**Trade-off yang diterima:** tidak ada — ini murni bugfix tanpa trade-off,
`parseFloat` cukup andal untuk format chapter MangaDex yang selalu berupa
angka desimal sederhana (belum pernah ditemukan format aneh seperti
rentang "10-11" di data yang diuji).

---

## 012 — Matikan `gestureEnabled` iOS di layar Reader

**Tanggal:** 2026-09-14
**Status:** Diterapkan (bugfix, dilaporkan user, iOS-only — belum
diverifikasi langsung karena lingkungan kerja tidak punya simulator iOS)

**Konteks:** User melaporkan di iOS: sebagian chapter tidak bisa
di-paging (macet), dan swipe kiri→kanan malah keluar dari Reader ke
MangaDetail. Root cause: `createNativeStackNavigator` React Navigation
mengaktifkan gesture swipe-back native iOS secara default
(`gestureEnabled: true`) di semua screen kecuali screen pertama stack.
Gesture recognizer itu berebutan dengan pan gesture `FlatList horizontal
pagingEnabled` yang dipakai mode page-by-page Reader (Milestone 8) —
keduanya sama-sama merespons swipe horizontal, dan di iOS gesture
recognizer sistem (edge-swipe-to-pop) punya prioritas lebih tinggi untuk
swipe yang mulai dekat tepi kiri layar.

**Keputusan:** set `options={{ gestureEnabled: false }}` khusus di
`<Stack.Screen name="Reader">` pada `BrowseNavigator`, `SearchNavigator`,
dan `LibraryNavigator` (ketiganya mendaftarkan Reader sebagai screen
tujuan dari MangaDetail). Tombol back manual di overlay Reader
(`Pressable` dengan ikon `ArrowLeft`, sudah ada sejak Milestone 8) tetap
jadi satu-satunya jalan keluar layar ini.

**Alasan:** Android tidak punya native edge-swipe-to-pop gesture by
default, jadi masalah ini murni spesifik iOS — `gestureEnabled: false`
tidak berdampak ke pengalaman Android sama sekali. Alternatif (mis. custom
`PanResponder` yang koordinasi dengan gesture navigator) jauh lebih rumit
untuk manfaat yang sama, sementara Reader sudah punya jalan keluar
eksplisit (tombol back) sehingga menghilangkan swipe-back di layar ini
tidak kehilangan fungsionalitas.

**Trade-off yang diterima:** user iOS kehilangan gestur "swipe-back" yang
biasa mereka pakai di layar lain untuk keluar dari Reader — harus pakai
tombol back eksplisit. Diterima karena gestur itu sendiri yang jadi
sumber bug (ambigu dengan gestur paging). **Perlu verifikasi lapangan**:
belum ada akses Xcode/simulator iOS di lingkungan kerja Claude untuk
sesi ini, jadi fix ini diturunkan murni dari pemahaman API React
Navigation + gejala yang dilaporkan user, bukan hasil pengujian langsung.

---

## 013 — Reader mengambil satu chapter lewat `GET /chapter/{id}`

**Tanggal:** 2026-12-28
**Status:** Diterapkan (bugfix)

**Konteks:** Reader perlu `externalUrl` sebuah chapter sebelum memuat
halaman. Sebelumnya dicari di hasil `/manga/{id}/feed`, yang dibatasi 100
chapter per request — chapter di luar itu tidak ditemukan.

**Keputusan:** ambil chapter itu saja lewat `GET /chapter/{id}`
(`getChapter`). Halaman baru diminta setelah data chapter berhasil dimuat;
kalau gagal, Reader menampilkan error, bukan menebak.

**Alternatif:** paginasi seluruh feed — beberapa request untuk manga panjang
(Berserk 400+ chapter) hanya demi satu field.

**Catatan:** `getMangaFeed` sekarang tidak dipakai screen mana pun.

---

## 014 — Library mengambil data manga dari API berdasar id

**Tanggal:** 2026-12-28
**Status:** Diterapkan

**Keputusan:** `librarySlice` tetap hanya menyimpan id. Library mengambil
judul/cover/status lewat `GET /manga?ids[]=...` (`getMangaByIds`), per 100 id.

**Alasan:** bookmark yang sudah tersimpan langsung jalan tanpa migrasi state,
dan data selalu terbaru.

**Trade-off yang diterima:** Library tidak bisa tampil tanpa internet. Kalau
offline cache (Milestone 10) dikerjakan, pertimbangkan menyimpan metadata
ringkas saat bookmark.

---

## 015 — Pengecekan domain WebView di-parse sendiri (`utils/isSameSite`)

**Tanggal:** 2026-12-28
**Status:** Diterapkan (bugfix keamanan, melengkapi #010)

**Konteks:** filter lama punya tiga celah: `eviltappytoon.com` lolos sebagai
`tappytoon.com`; `mangaplus.shueisha.co.jp` membuka semua domain `.co.jp`; dan
`URL.hostname` milik React Native (regex) membaca
`https://spam.example/x@tappytoon.com` sebagai `tappytoon.com`. Celah ketiga
tidak muncul di Jest karena Jest memakai `URL` Node.

**Keputusan:** parse hostname sendiri, cocokkan domain persis atau subdomain
(dengan titik), dan perlakukan `co.jp`, `com.au`, dst. sebagai akhiran bersama.
URL yang tidak bisa dibaca ditolak.

**Trade-off yang diterima:** daftar akhiran bersama cuma heuristik, bukan
Public Suffix List. Host bersama seperti `blogspot.com` masih dianggap satu
situs; diterima karena `externalUrl` berasal dari situs penerbit resmi.

**Batas di Android:** `react-native-webview` hanya menunggu jawaban
`onShouldStartLoadWithRequest` 250 ms; lewat dari itu navigasi **diizinkan**.
Filter ini mengurangi redirect spam, bukan jaminan.

---

## 016 — Daftar chapter diurutkan menurut nomor chapter, bukan per volume

**Tanggal:** 2026-12-28
**Status:** Diterapkan

**Konteks:** `/aggregate` mengelompokkan chapter per volume. Chapter terbaru
biasanya belum punya volume (`none`) dan dulu jatuh ke paling bawah (Tsukimichi:
Ch. 115–122 di bawah Vol. 1), sehingga urutan "Terlama dulu" akan dimulai dari
chapter terbaru.

**Keputusan:** ratakan semua volume lalu urutkan menurut nomor chapter. Chapter
tanpa nomor (oneshot) dianggap paling awal.

**Trade-off yang diterima:** manga yang penomorannya mulai dari 1 lagi di tiap
volume akan tercampur antar volume. Jarang, dan label tetap menyebut volumenya.

---

## 017 — Infinite scroll memakai `infiniteQuery` RTK Query

**Tanggal:** 2026-12-28
**Status:** Diterapkan

**Konteks:** Browse dan Search berhenti di 20 manga pertama.

**Keputusan:** `searchManga` menjadi `infiniteQuery` (offset naik per 20,
berhenti di `total` atau 10.000, batas MangaDex). Logika bersama Browse dan
Search ada di `src/hooks/useMangaSearch.ts`. Manga yang muncul di dua halaman
dibuang berdasar id, karena urutan "paling banyak di-follow" bisa bergeser di
antara dua request. Tidak digabung manual lewat `merge` / state lokal: lebih
banyak kode sendiri untuk hal yang sudah disediakan library.

**Trade-off yang diterima:** semua halaman yang sudah dimuat disimpan di
memori selama layar memakainya. Tipe hook RTK Query 2.12 tidak membuka
`isFetchNextPageError`, jadi kegagalan halaman lanjutan disimpulkan dari
`isError` saat data pencarian yang sama sudah ada.

---

## 018 — Grid memakai thumbnail cover 512px, detail memakai gambar asli

**Tanggal:** 2026-12-28
**Status:** Diterapkan

**Konteks:** card grid memuat cover asli (contoh: 0,3–2,2 MB per gambar);
dengan infinite scroll, cover masih kosong lama setelah scroll cepat.

**Keputusan:** `mapMangaListItem` memakai `<file>.512.jpg` (110–270 KB pada
contoh yang sama). `mapManga` tetap memakai file asli untuk cover besar di
MangaDetail. Screen dan component tidak perlu tahu bedanya.

**Trade-off yang diterima:** di layar 3x, card sedikit lebih lebar dari 512px
sehingga gambar diperbesar tipis.

---

## 019 — Posisi baca per manga dan pindah chapter di Reader

**Tanggal:** 2026-12-29
**Status:** Diterapkan

**Konteks:** pindah chapter harus kembali dulu ke MangaDetail, posisi baca
hilang saat keluar, dan halaman yang gagal dimuat cuma jadi layar hitam.

**Keputusan:**
- `librarySlice` menyimpan satu posisi `{ chapterId, page }` per manga di
  `lastRead`. Field-nya opsional karena data lama yang sudah tersimpan tidak
  punya field ini (redux-persist mengganti seluruh object `library`), jadi
  tidak perlu migrasi.
- Urutan chapter diambil dari aggregate yang sama dengan MangaDetail, lewat
  `src/utils/chapters.ts`. Chapter yang tidak tersedia dilewati.
- Pindah chapter memakai `navigation.replace`, sehingga tombol back tetap
  kembali ke MangaDetail. Mode baca dikirim lewat route params.
- "Try again" di satu halaman memuat ulang semua halaman yang gagal dan
  meminta server gambar baru ke `/at-home/server`.

**Trade-off yang diterima:** membaca chapter lama menimpa posisi chapter yang
lebih baru. Untuk chapter eksternal hanya chapter-nya yang diingat. Proxy
men-cache `/at-home/server` 5 menit, jadi percobaan ulang dalam jeda itu bisa
mendapat server yang sama.

---

## 020 — Filter genre: dropdown checkbox, hasil harus cocok semua

**Tanggal:** 2026-12-29
**Status:** Diterapkan

**Konteks:** deretan chip hanya bisa memilih satu genre, dan 25 genre harus
digeser ke samping.

**Keputusan:**
- Satu tombol "Genre" membuka daftar checkbox. Hasil baru dimuat setelah
  "Apply"; tap di luar atau tombol back membatalkan.
- Beberapa genre berarti manga harus punya **semuanya** (bawaan
  `includedTags[]` MangaDex). Pilihan user; alternatifnya "salah satu"
  (`includedTagsMode=OR`).
- Dibuat dengan `Modal` bawaan, tanpa dependency baru.
- Posisi dropdown dihitung dari koordinat sentuhan. `measureInWindow` tidak
  menghitung geseran header sticky, sehingga di iOS panel tergambar di luar
  layar setelah grid digulung.

**Trade-off yang diterima:** makin banyak genre dicentang, hasil makin sedikit
dan bisa kosong. Pilihan tidak disimpan setelah app ditutup. Kalau diaktifkan
tanpa sentuhan (mis. VoiceOver), dropdown muncul di posisi tetap.

---

## 021 — Filter status dan urutan di Browse

**Tanggal:** 2026-12-29
**Status:** Diterapkan

**Konteks:** Browse cuma bisa urut "paling banyak di-follow" dan difilter genre.

**Keputusan:**
- Status (Ongoing, Completed, Hiatus, Cancelled) boleh pilih beberapa; manga
  cukup cocok salah satu.
- Urutan satu pilihan dan langsung diterapkan: Popular (default,
  `followedCount`), Top rated (`rating`), Updated (`latestUploadedChapter`),
  Newest (`createdAt`).
- Updated dan Newest hanya menampilkan manga yang punya chapter Inggris
  (`availableTranslatedLanguage[]=en`). Saat dicek 2026-12-29, 15 dari 20 judul
  teratas menurut `createdAt` tidak punya chapter Inggris sama sekali.
- Satu komponen `FilterDropdown` untuk ketiganya.
- Label "Updated", bukan "Latest chapter", supaya tiga tombol muat sebaris di
  layar 360 dp.
- Erotica tetap tampil (pilihan user).

**Trade-off yang diterima:** urutan Updated memakai waktu upload bahasa apa
pun, jadi bisa saja chapter terbarunya bukan bahasa Inggris. Status adalah
status terbit karya asli, bukan status terjemahan. Search belum punya filter,
dan pilihan tidak disimpan setelah app ditutup.

---

## 022 — Browse dibagi tiga bagian

**Tanggal:** 2026-12-29
**Status:** Diterapkan

**Konteks:** Browse cuma satu grid, jadi chapter baru tidak kelihatan.

**Keputusan:** satu halaman berisi New chapters (dua baris, geser ke samping),
Most popular (10 judul paling banyak di-follow), lalu All manga (grid + filter).
Tidak ada layar baru.

- All manga mulai dari **Top rated**, bukan Popular, supaya tidak mengulang rak
  di atasnya.
- New chapters memakai feed `/chapter` berbahasa Inggris, bukan urutan
  `latestUploadedChapter` (yang menghitung upload bahasa apa pun). Cover
  diambil lewat satu request `/manga?ids[]` tambahan.
- Setelah filter diterapkan, list berhenti di filter bar, bukan paling atas.
- Tap kartu membuka detail manga, bukan langsung Reader.

**Trade-off yang diterima:** Browse sekarang mengirim lima request saat dibuka
(sebelumnya dua). Di layar 360×640 bagian All manga baru terlihat setelah
scroll. Browse tetap terpasang di tab, jadi data baru hanya datang lewat
pull-to-refresh atau saat app dibuka lagi.

**Pull-to-refresh:** memuat ulang ketiga bagian; All manga hanya dari halaman
pertama supaya satu tarikan tidak jadi belasan request. Refresh yang gagal
membiarkan isi lama. Proxy menyimpan jawaban 5 menit (`max-age=300`), jadi
hasil tarikan bisa tertinggal sampai sekitar 5 menit — sengaja tidak diakali
supaya batas request MangaDex tetap terlindungi.

---

## 023 — Tanggal chapter di MangaDetail

**Tanggal:** 2026-12-29
**Status:** Diterapkan

**Konteks:** daftar chapter diambil dari `/aggregate`, yang tidak membawa
tanggal.

**Keputusan:** daftar tetap dari `/aggregate`; tanggal menyusul dari
`/manga/{id}/feed` (500 per request, semua halaman). Yang ditampilkan
`readableAt`, sama dengan rak New chapters: umur ("3d ago") kalau belum
seminggu, selebihnya tanggal ("Oct 28, 2026").

**Trade-off yang diterima:** tanggalnya tanggal terbit di MangaDex, bukan
tanggal rilis asli di Jepang/Korea. Manga dengan ribuan chapter butuh beberapa
request tambahan; kalau salah satunya gagal, daftar tetap tampil tanpa tanggal.

---

## 024 — Ikon app dan splash screen

**Tanggal:** 2026-12-29
**Status:** Diterapkan

**Konteks:** app masih memakai ikon dan launch screen bawaan template.

**Keputusan:** ikon tiga panel komik (dipilih dari tiga opsi; dua lainnya
monogram "M" dan balon kata). Splash dibuat native tanpa library: launch
screen di iOS, tema di Android. Di iOS tampilan yang sama ditaruh di belakang
root view React Native (`AppDelegate.swift`), dan di Android lewat
`windowBackground`, supaya tidak ada layar putih selagi JavaScript dimuat.

**Trade-off yang diterima:** splash tidak bisa ditahan sampai data tampil;
hilang begitu layar pertama digambar. Tulisan di launch screen iOS berupa
gambar (font custom tidak tersedia di sana). Android tidak menampilkan
tulisan. `customize(_:)` memakai `RCTRootView`, yang sudah ditandai
deprecated oleh React Native.

---

## 025 — Format deskripsi manga tanpa library markdown

**Tanggal:** 2026-12-29
**Status:** Diterapkan

**Konteks:** deskripsi dari MangaDex berisi markdown. Dari 296 deskripsi yang
dicek: garis pemisah 96, link 91, tebal 73, daftar 52, miring 19.

**Keputusan:** parser kecil sendiri (`utils/markdown.ts`) untuk bentuk-bentuk
itu saja. Link hanya `http`/`https` dan dibuka di browser perangkat, karena
deskripsi bisa diubah siapa saja.

**Trade-off yang diterima:** sintaks lain tampil apa adanya. Miring tidak
terlihat di iOS karena Inter yang dibundel tidak punya varian miring.

---

## 026 — Signing release Android lewat keystore.properties

**Tanggal:** 2026-12-30
**Status:** Diterapkan

**Konteks:** build release masih ditandatangani dengan kunci debug.

**Keputusan:** `android/app/build.gradle` membaca `android/keystore.properties`
(`storeFile`, relatif ke `android/app`, lalu `storePassword`, `keyAlias`,
`keyPassword`). File itu dan keystore-nya diabaikan Git dan disimpan sendiri di
luar repo.

**Trade-off yang diterima:** tanpa `keystore.properties` build tetap jalan
dengan kunci debug, tanpa peringatan, supaya repo yang baru di-clone tidak
gagal build. Cek dengan `./gradlew :app:signingReport` sebelum membagikan APK.

---

## 027 — Bundle ID iOS `com.domibowo.mangaholic`

**Tanggal:** 2026-12-31
**Status:** Diterapkan

**Konteks:** Bundle ID iOS masih bawaan template
(`org.reactjs.native.example.*`).

**Keputusan:** `com.domibowo.mangaholic`. Bundle ID harus unik di seluruh
akun Apple, jadi dipakai nama pemilik repo sebagai awalan.

**Trade-off yang diterima:** berbeda dari `applicationId` Android
(`com.mangaholic`), yang tidak diubah. Instalasi iOS lama dianggap aplikasi
lain, sehingga library yang tersimpan di sana tidak ikut pindah.

---

## 028 — Ikon status bar: gelap di app, terang di Reader

**Tanggal:** 2026-12-31
**Status:** Diterapkan

**Konteks:** ikon status bar hilang di atas cover gelap dan di Reader yang
hitam. Di HP bermode gelap ikonnya putih di atas latar krem.

**Keputusan:** app selalu `dark-content` (belum ada dark mode), Reader
`light-content`. Di halaman manga, gradasi putih di belakang status bar lewat
`backgroundImage` bawaan React Native, tanpa dependency gradient.

**Trade-off yang diterima:** bagian paling atas cover jadi agak pudar. Kalau
dark mode dikerjakan, `dark-content` yang tetap ini perlu diubah.

**Diubah oleh #032:** ikon di app sekarang mengikuti tema.

---

## 029 — Animasi splash "panel manga"

**Tanggal:** 2026-12-31
**Status:** Diterapkan

**Konteks:** splash berupa logo diam terasa seperti app korporat. Tujuannya
app terasa bernuansa manga sejak dibuka.

**Urutan (sekitar 2 detik):**

| Waktu (detik) | Gerak |
|---|---|
| 0 – 0,6 | tiga panel menghantam masuk ke kotak kuning: atas, kanan, bawah |
| 0,6 – 1,4 | kotak meletup, garis kecepatan memancar, "Mangaholic" naik |
| 1,4 – 1,8 | zoom masuk ke panel krem (warnanya sama dengan latar app) |
| 1,8 – 2,0 | lapisan memudar, Browse terlihat |

**Aturan:**

- Diputar sekali tiap app baru dijalankan, tidak saat kembali dari app lain.
- Dilewati kalau HP memakai pengaturan "kurangi gerakan".
- Layar tidak bisa disentuh selama animasi. Browse dimuat di belakangnya.
- Tidak menunggu data, tanpa suara, tanpa dependency baru.

**Perubahan:**

- Splash native (Android dan iOS) menjadi kotak kuning kosong, tanpa panel
  dan tanpa tulisan, supaya sambungan ke animasi tidak melompat. Tulisan di
  launch screen iOS (#024) jadi muncul lewat animasi, juga di Android.
- `MainActivity` mematikan animasi keluar splash bawaan Android 12+, yang
  memudarkan ikon dulu sehingga kotaknya berkedip.
- Jest memakai mock kecil di `__mocks__/react-native-reanimated.js`, karena mock
  bawaan Reanimated 4.6 gagal dimuat di preset React Native ini.
- Component baru `src/components/SplashAnimation/` (Reanimated dan
  react-native-svg, keduanya sudah terpasang), dipasang di `App.tsx` di atas
  navigator.

**Pendekatan yang dipertimbangkan:**

| Cara | Trade-off | |
|---|---|---|
| Lapisan animasi di JavaScript | sama di dua platform; baru bergerak setelah JavaScript siap | dipilih |
| Animasi di splash native | hanya bisa di Android 12+; launch screen iOS harus diam | ditolak |
| Lottie | dependency baru dan file animasi yang harus dibuat terpisah | ditolak |

**Trade-off yang diterima:** sekitar 2 detik sebelum layar bisa disentuh.
Kalau app lambat dibuka, yang terlihat dulu kotak kuning kosong.

**Temuan saat dicek di perangkat:**

- `transformOrigin` berbentuk teks hanya membaca angka bulat (`"80.5px"` jadi
  `5px`), jadi dipakai bentuk array.
- Android memudarkan tiap lapisan sendiri, sehingga Browse tampak kekuningan.
  Dipakai `needsOffscreenAlphaCompositing`.
- Tepi panel sedikit lunak di ujung zoom, hanya sekejap dan dibiarkan.

**Test:** lapisan hilang setelah selesai, dilewati saat "kurangi gerakan", tidak
diputar ulang, titik zoom benar, dan memudar sebagai satu gambar. Geraknya
dicek lewat rekaman layar APK release (emulator Android 16) dan build Release
(simulator iPhone 17 Pro). Belum dicek: HP fisik, Android 11 ke bawah, dan
"kurangi gerakan" di iOS.

---

## 030 — Laporan MangaDex@Home ditunda

**Tanggal:** 2026-12-31
**Status:** Ditunda

**Konteks:** [dokumentasi MangaDex](https://api.mangadex.org/docs/04-chapter/retrieving-chapter/)
meminta client melapor ke `POST https://api.mangadex.network/report` untuk tiap
gambar yang diambil dari server di luar `mangadex.org`, berhasil atau gagal:
`url`, `success`, `bytes`, `duration`, `cached` (`true` kalau header `X-Cache`
berawalan `HIT`, menurut
[halaman dokumentasi lama](https://api.mangadex.org/docs/retrieving-chapter)).
Kalau gagal, client juga diminta mengambil server baru dari
`/at-home/server`. Halaman chapter app ini berasal dari server
`*.mangadex.network`, jadi aturan itu berlaku.

**Temuan (31 Desember 2026):**

- `api.mangadex.network` membalas HTTP 522 (server asal tidak bisa dihubungi)
  untuk `/ping` dan `OPTIONS /report` dari laptop pengembang, dan untuk `/ping`
  dari satu jaringan lain.
- Ekstensi MangaDex milik Keiyoushi (pihak ketiga)
  [menghapus laporan ini pada Agustus 2025](https://github.com/keiyoushi/extensions-source/pull/10250)
  dengan catatan bahwa laporan tidak diwajibkan lagi dan situs MangaDex tidak
  mengirimnya. Pernyataan resmi dari MangaDex tidak ditemukan.
- `Image` React Native tidak memberi semua data. `url`, `success`, dan
  `duration` bisa diukur. `bytes` hanya ada di iOS (`onProgress`); di Android
  nilainya tingkat kemajuan, bukan byte. Header `X-Cache` tidak diteruskan saat
  gambar berhasil dimuat.

**Keputusan:** belum dikerjakan. Laporan tidak akan sampai dan tidak bisa diuji.

**Pendekatan yang dipertimbangkan:**

| Cara | Trade-off | |
|---|---|---|
| Catat dan tunda | permintaan di dokumentasi belum dipenuhi | dipilih |
| JavaScript saja: `bytes` dan `cached` dari permintaan kecil tambahan | satu permintaan ekstra per halaman; `cached` menggambarkan permintaan kedua | ditolak |
| Kode native yang membaca respons gambar (Android dan iOS) | paling akurat dan paling besar | ditolak selama server laporan mati |

**Cek lagi kalau:** `https://api.mangadex.network/ping` sudah menjawab, atau
MangaDex menyatakan resmi apakah laporan masih diwajibkan.

**Terkait:** tombol "Try again" di Reader sudah meminta `/at-home/server` lagi,
tapi proxy menyimpan jawabannya 5 menit, sehingga server yang sama bisa kembali.
Belum diubah.

---

## 031 — Continue reading dan For you dari kebiasaan baca

**Tanggal:** 2026-12-31
**Status:** Diterapkan

**Konteks:** app menebak manga mana yang disukai dari cara membacanya. Manga
yang cuma dicoba sebentar lalu ditinggal tidak ditawarkan lagi; yang dibaca
berulang didahulukan.

**Tujuan:** kembali ke bacaan dengan satu ketukan, dan menemukan manga lain yang
sesuai selera.

**Bukan tujuan:** akun atau sinkronisasi antar HP, label "unpreferred" yang
terlihat, menghapus riwayat satu per satu, notifikasi, perubahan di Search dan
Library.

### Status per manga

Dihitung dari catatan di HP setiap dibutuhkan, tidak disimpan. Diperiksa
berurutan dari atas.

| Status | Syarat |
|---|---|
| Preferred | dibaca di 2 hari berbeda, atau 3 chapter selesai |
| Unpreferred | semua syarat: hanya 1 chapter pernah dibuka, tidak selesai, tidak dibuka lagi selama 7 hari, manga punya lebih dari 5 chapter, tidak di-bookmark |
| Netral | selain itu |

- "Dibaca" berarti halaman chapter benar-benar tampil di Reader. Membuka
  detail saja tidak dihitung.
- "Selesai" berarti halaman terakhir chapter tercapai.
- Chapter di situs resmi (WebView) dihitung sebagai hari baca, tapi tidak pernah
  membuat manga jadi unpreferred, karena halamannya tidak bisa dihitung.
- Jumlah chapter yang belum diketahui dianggap sedikit, supaya tidak salah
  menilai.
- Pembaca yang sudah sampai chapter terbaru tidak akan jadi unpreferred, karena
  chapternya selesai.
- Manga unpreferred yang dibuka lagi di hari lain menjadi preferred.

### Tampilan Browse

Teks UI berbahasa Inggris. Dua bagian bertanda `+` baru.

```
Mangaholic
+ Continue reading
  [cover] Manga A    [cover] Manga B    ->
          Ch. 12             Ch. 3
          Page 8             Page 1
  New chapters       (tidak berubah)
+ For you
  Because you read Fantasy and Action
  [cover] [cover] [cover] [cover]       ->
  Most popular       (tidak berubah)
  All manga          (tidak berubah)
```

**Continue reading**

- Isi: semua manga di riwayat kecuali unpreferred, paling banyak 10. Preferred
  di depan, lalu yang paling baru dibaca.
- Ketukan membuka Reader di chapter dan halaman terakhir.
- Tersembunyi kalau kosong.

**For you**

- Genre: 3 yang paling sering muncul di manga preferred (hanya tag kelompok
  `genre`).
- Isi: manga paling banyak di-follow yang punya salah satu genre itu. Dibuang:
  yang ada di riwayat, di bookmark, dan di rak Most popular. Ditampilkan paling
  banyak 10.
- Filter genre di Browse tetap "harus semua"; hanya For you yang memakai "salah
  satu".
- Tersembunyi kalau belum ada manga preferred atau hasilnya kosong.

Gagal memuat ditangani seperti rak lain: pesan dan "Try again".

### Catatan yang disimpan

Field baru `history` di `librarySlice`, per manga: waktu terakhir dibaca, hari
baca (cukup 2), chapter yang dibuka (cukup 2), chapter yang selesai (cukup 3),
chapter terakhir beserta labelnya, jumlah chapter, dan apakah pernah lewat
WebView. Nomor halaman tetap diambil dari `lastRead`, yang tidak diubah. Field-nya opsional, jadi data
tersimpan tidak perlu dimigrasi. Riwayat mulai terisi sejak fitur ini terpasang.

### Pembagian kode

| Tempat | Isi |
|---|---|
| `src/utils/readingStatus.ts` (baru) | menentukan status dan memilih genre; waktu sekarang diberikan dari luar supaya bisa dites |
| `src/store/librarySlice.ts` | field `history` dan reducer-nya |
| `src/screens/Reader` | mencatat saat halaman tampil dan saat selesai |
| `src/api/mangadexApi.ts` | endpoint rekomendasi (`includedTagsMode=OR`, 40 hasil sebelum disaring) |
| `src/screens/Browse/Browse.hooks.ts` | merangkai isi kedua rak |
| `src/components/ContinueCard.tsx` (baru) | kartu Continue reading |

Tanpa dependency baru.

**Urutan pengerjaan:** catatan dan status, lalu Continue reading, lalu For you.

### Pendekatan yang dipertimbangkan

| Cara | Trade-off | |
|---|---|---|
| Aturan sederhana di HP | mudah dijelaskan dan dites; kasar | dipilih |
| Skor yang meluruh seiring waktu | lebih halus; hasilnya sulit dijelaskan dan disetel | ditolak |
| Rekomendasi dari server | butuh akun dan backend | ditolak |

**Trade-off yang diterima:** tebakan bisa salah, misalnya pembaca cuma sedang
sibuk; akibatnya manga itu hanya hilang dari Continue reading dan masih bisa
dibuka lagi lewat Search. Angka 2 hari, 3 chapter, 7 hari, dan 5 chapter adalah
tebakan awal. Riwayat hilang kalau app dihapus.

**Test:** aturan status dan pemilihan genre (waktu disuntikkan), pencatatan di
Reader, dan isi kedua rak. Dicek juga dengan membaca chapter sungguhan di
simulator iPhone 17 Pro dan emulator Android 16. Belum dicek di perangkat: HP
fisik, unpreferred setelah 7 hari (hanya lewat test), dan chapter WebView.

**Tambahan 31 Desember 2026: For you hanya menyarankan yang bisa dibaca.**
Sebagian judul masih ditandai punya terjemahan Inggris padahal daftar chapternya
kosong karena diturunkan (dari 40 kandidat yang dicek: One-Punch Man, Sousou no
Frieren, dan Kaette Kudasai! Akutsu-san). `availableTranslatedLanguage` dan
`hasAvailableChapters` tidak menyaringnya, jadi `mangadexApi` mengecek
`/manga/{id}/aggregate` tiap kandidat: lima sekaligus, jeda 1 detik, berhenti
begitu rak terisi 10.

Harganya: biasanya 10–15 request tambahan, dan For you muncul sedikit lebih
lambat. Kalau pengecekan sebuah judul gagal, judul itu tetap ditampilkan. Rak
"Most popular" dan "All manga" tidak dicek.

---

## 032 — Kenyamanan baca: dark mode, mode baca, zoom, offline, aksesibilitas

**Tanggal:** 2026-12-31
**Status:** Diterapkan

**Dark mode.** Mengikuti tema HP, dengan pilihan System / Light / Dark di
header Library. Warna jadi variabel tema lewat `vars()` NativeWind, sehingga
className yang ada tidak perlu diberi `dark:` satu per satu. Satu sumber warna
di `src/utils/palette.ts`.

**Mode baca.** Tombol di toolbar Reader yang memberi rona hangat di atas
halaman (`mixBlendMode: 'multiply'`: putih jadi krem, hitam tetap hitam).
Android 9 ke bawah memakai lapisan transparan biasa. Pilihannya disimpan.

Kekuatannya diatur dengan slider "Warmth" yang muncul selama mode menyala
(dependency `@react-native-community/slider`). Posisi tengah sama dengan rona
semula. Alternatif tiga tingkat tetap tanpa dependency ditolak karena kurang
halus.

**Zoom.** Cubit 1–4×, geser saat diperbesar, ketuk dua kali 2,5×. Geser
halaman berhenti selama diperbesar. Versi pertama hanya mode per halaman.
`react-native-gesture-handler` dan `reanimated` sudah terpasang.

**Baca offline.** Tombol unduh per chapter dan bagian Downloads di Library.
Satu dependency baru: `@dr.pogodin/react-native-fs`. Unduhan hanya lewat
`api/`. Yang disimpan path relatif, karena folder app di iOS bisa berubah saat
update. Chapter situs resmi (WebView) tidak bisa diunduh.

**Aksesibilitas.** Warna teks dinaikkan ke kontras minimal 4,5:1 (kuning brand
tetap), tombol ikon diberi label, ukuran sentuh minimal 44.

### Pendekatan yang dipertimbangkan

| Cara | Trade-off | |
|---|---|---|
| Tombol unduh per chapter | perlu satu ketukan; ukuran penyimpanan terkendali | dipilih |
| Chapter yang dibaca tersimpan otomatis | praktis; penyimpanan membengkak tanpa disadari | ditolak |
| `Image.prefetch` tanpa dependency | cache bisa dibuang sistem kapan saja | ditolak |

**Trade-off yang diterima:** ketuk sekali di Reader sedikit lebih lambat karena
menunggu ketukan kedua. Splash tetap terang di dark mode.

### Temuan saat dikerjakan

- **Versi library file dikunci di 2.40.4.** 2.42.0 memakai `ArrayBuffer` di
  spec TurboModule; codegen React Native 0.87.1 menolaknya di Android. Jest
  tidak menangkapnya karena library-nya ditiru, jadi setiap kenaikan versi
  harus di-build di kedua platform.
- **`h-11` hanya 38,5 pt.** NativeWind di HP memakai 1rem = 14. Ukuran sentuh
  ditulis dalam piksel (`h-[44px]`) atau ditambah `hitSlop`.
- **Splash dan status bar.** `StatusBar` yang dipasang belakangan menang, jadi
  `App` yang menahan ikon tetap gelap sampai splash selesai.
- **Unduhan yang terpotong.** App yang ditutup di tengah unduhan meninggalkan
  halaman tanpa catatan; folder seperti itu dihapus saat app dibuka.
- **Warna teks terang yang berubah:** abu `ink-muted` dan `ink-faint`, warna
  status, dan warna teks chip.
- **Geseran dihitung sebagai ketukan.** Gestur ketuk tidak membatasi jarak
  secara default, jadi di Android tiap geser halaman menyembunyikan atau
  memunculkan toolbar. Ketuk dan ketuk dua kali dibatasi `maxDistance: 10`.
- **Huruf sistem besar.** Kartu, rak Browse, dan kotak Search bertinggi tetap
  memotong teks. Sekarang memakai tinggi minimum, dan baris chapter boleh dua
  baris supaya nomornya tidak hilang. Judul panjang tetap disingkat.

### Batasan yang diterima

- Unduhan memakai kualitas penuh (contoh: 17 halaman = 58 MB).
- Unduhan hanya berjalan selama app terbuka.
- App tidak mendeteksi koneksi (perlu dependency baru). Selama daftar chapter
  masih di cache, tombol sebelum/sesudah tetap aktif walau tetangganya belum
  diunduh; layar gagal muat punya tombol chapter supaya bisa kembali.
- Dialog sistem Android tetap memakai tema saat app dibuka, kalau pilihan tema
  di app berbeda dari tema HP.
- Lapisan hangat untuk Android 9 ke bawah hanya dicek lewat test.

