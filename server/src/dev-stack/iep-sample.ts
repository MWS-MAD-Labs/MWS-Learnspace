import { IepAdaptation, IepDurationUnit, IepFrequencyPeriod, IepNeedBasis, IepWeekday } from "../constants/iep-program";

// The words of the sample IEP, all made up: the seeds put the name of their student in the place of the name here.
const SAMPLE_NAME = "Kirana";

export function named<T>(value: T, name: string): T {
  if (typeof value === "string") return value.replaceAll(SAMPLE_NAME, name) as T;
  if (Array.isArray(value)) return value.map((item) => named(item, name)) as T;
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, named(item, name)])) as T;
  return value;
}

export type Skill = "read" | "focus" | "write";

// The Plan IEP of a semester as a school writes it, for a student named Kirana (see `named`): three long term goals, each with the short term goals that the months follow.
export const LONG_GOALS = [
  {
    area: "Area Membaca",
    statement: "Pada akhir semester, Kirana mampu membaca kalimat sederhana (lima sampai delapan kata) dengan lancar dan menjawab pertanyaan tentang isi bacaan.",
    short_goals: [
      {
        statement: "Kirana mampu membaca kata dasar (suku kata terbuka dan tertutup) dari kartu kata dengan benar pada 4 dari 5 kesempatan.",
        strategies: [
          { title: "Pendekatan fonik multisensori", description: "Mengenalkan bunyi huruf dengan gambar, gerakan tangan, dan menelusuri huruf pada pasir sebelum merangkai suku kata." },
          { title: "Kartu kata bergambar", description: "Kartu kata dengan gambar pendukung dipakai berulang dalam sesi pendek lima menit setiap hari." },
        ],
      },
      {
        statement: "Kirana mampu membaca kalimat sederhana dan menjawab dua pertanyaan tentang isinya pada 4 dari 5 kesempatan.",
        strategies: [
          { title: "Shared reading", description: "Guru dan Kirana membaca teks pendek bergantian, lalu guru bertanya dengan pertanyaan siapa, di mana, dan apa." },
          { title: "Penunjuk baris bacaan", description: "Kirana memakai penggaris atau penunjuk baris agar tidak melewatkan kata saat membaca." },
        ],
      },
    ],
  },
  {
    area: "Area Regulasi Fokus & Interaksi Sosial",
    statement: "Pada akhir semester, Kirana mampu bertahan pada tugas meja dan bergabung dalam aktivitas bersama teman dengan dukungan seminimal mungkin.",
    short_goals: [
      {
        statement: "Kirana mampu mempertahankan fokus pada satu tugas meja selama 10 menit dengan paling banyak satu pengingat verbal.",
        strategies: [
          { title: "Visual timer dan jadwal bergambar", description: "Waktu kerja ditunjukkan dengan timer visual dan jadwal bergambar agar Kirana tahu kapan tugas selesai." },
          { title: "Chunking tugas", description: "Tugas dipecah menjadi langkah kecil, dan setiap langkah selesai diberi tanda centang." },
        ],
      },
      {
        statement: "Kirana mampu menyapa teman dan bergabung dalam permainan kelompok kecil tanpa dibantu guru pada 3 dari 5 kesempatan teramati.",
        strategies: [
          { title: "Skrip sosial", description: "Kalimat singkat untuk menyapa dan meminta bergabung dilatih lewat bermain peran sebelum jam istirahat." },
          { title: "Teman sebaya pendamping", description: "Satu teman sebaya ditunjuk sebagai pendamping bermain pada kegiatan kelompok kecil." },
        ],
      },
    ],
  },
  {
    area: "Area Keterampilan Menulis & Bercerita",
    statement: "Pada akhir semester, Kirana mampu menulis dua sampai tiga kalimat tentang pengalamannya dengan tulisan yang terbaca.",
    short_goals: [
      {
        statement: "Kirana mampu menulis kata dasar dengan bentuk huruf yang benar dan ukuran yang konsisten pada garis tulis.",
        strategies: [
          { title: "Latihan motorik halus", description: "Sebelum menulis, Kirana bermain adonan, menjepit, dan menggunting selama lima menit untuk menguatkan genggaman." },
          { title: "Buku bergaris tiga warna", description: "Garis atas, tengah, dan bawah diberi warna agar ukuran huruf lebih mudah diatur." },
        ],
      },
      {
        statement: "Kirana mampu menulis dua sampai tiga kalimat tentang pengalamannya dengan bantuan kerangka kalimat.",
        strategies: [
          { title: "Kerangka kalimat", description: "Kerangka seperti 'Hari ini aku ... bersama ... Aku merasa ...' disediakan sebagai pegangan menulis." },
          { title: "Bercerita lisan sebelum menulis", description: "Kirana menceritakan idenya kepada guru lebih dulu, lalu menuliskan kalimat yang sudah ia ucapkan." },
        ],
      },
    ],
  },
];

export const PROGRAM = {
  learning: [{ expectation: "Mengikuti pembelajaran kelas reguler dengan instruksi bertahap dan dukungan visual.", strategies: ["Instruksi visual dan lisan secara bertahap", "Penugasan dalam potongan kecil"], assessments: ["Pengamatan harian", "Contoh pekerjaan"] }],
  identity: { need_basis: IepNeedBasis.IDENTIFIED, placement: "Kelas Reguler dengan bantuan guru pembimbing" },
  performance: {
    assessments: "Asesmen awal semester oleh Resource Center (observasi kelas, tes membaca permulaan, dan wawancara orang tua) menunjukkan Kirana belajar paling baik dengan petunjuk visual dan langkah pendek.",
    strengths: [
      { area: "Area Membaca", text: "Mengenali sebagian besar huruf dan menyukai buku bergambar." },
      { area: "Area Regulasi Fokus & Interaksi Sosial", text: "Ramah saat disapa dan senang bekerja bersama satu teman yang ia kenal." },
      { area: "Area Keterampilan Menulis & Bercerita", text: "Kaya ide ketika bercerita secara lisan tentang keluarganya." },
    ],
    needs: [
      { area: "Area Membaca", text: "Merangkai suku kata menjadi kata masih sering tertukar, terutama huruf yang bentuknya mirip." },
      { area: "Area Regulasi Fokus & Interaksi Sosial", text: "Perhatiannya mudah beralih saat suasana kelas ramai, dan ia menunggu diajak sebelum bergabung bermain." },
      { area: "Area Keterampilan Menulis & Bercerita", text: "Genggaman pensil belum stabil sehingga bentuk dan ukuran huruf belum konsisten." },
    ],
    impacts: [
      { area: "Area Membaca", text: "Kirana membutuhkan waktu lebih lama membaca instruksi tugas dan masih bergantung pada gambar." },
      { area: "Area Regulasi Fokus & Interaksi Sosial", text: "Tugas meja sering belum selesai pada waktunya dan Kirana kurang terlibat saat kegiatan kelompok." },
      { area: "Area Keterampilan Menulis & Bercerita", text: "Tulisan sulit dibaca dan Kirana cepat lelah saat harus menulis lebih dari satu baris." },
    ],
  },
  services: {
    subjects: [
      { subject: "Math", adaptation: IepAdaptation.ACCOMMODATION },
      { subject: "Bahasa Indonesia", adaptation: IepAdaptation.MODIFICATION },
      { subject: "English", adaptation: IepAdaptation.MODIFICATION },
      { subject: "Science", adaptation: IepAdaptation.ACCOMMODATION },
    ],
    non_academic: {
      duration: { from: 20, to: 30, unit: IepDurationUnit.MINUTES },
      frequency: { times_from: 2, times_to: 3, every: 1, per: IepFrequencyPeriod.WEEK },
      location: "Resource Center",
      items: [
        { item: "Motorik", adaptation: IepAdaptation.OPTION },
        { item: "Komunikasi fungsional", adaptation: IepAdaptation.OPTION },
      ],
    },
    accommodations: {
      instructional: ["Penerapan metode chunking, yaitu pemecahan tugas panjang menjadi beberapa sesi pendek", "Penyediaan instruksi tertulis ringkas untuk tugas berinstruksi bertahap", "Penggunaan isyarat non verbal yang disepakati bersama siswa sebagai pengganti teguran verbal"],
      environment: ["Penempatan tempat duduk yang disesuaikan Visual Planner", "Menyediakan calm corner, reading corner dan nature corner"],
      assessment: ["Memberikan waktu yang lebih panjang (untuk self-editing)", "Memberikan jeda dalam kegiatan sesuai dengan frekuensi"],
    },
  },
  schedule: [
    { name: "Sesi membaca permulaan", days: [IepWeekday.MONDAY, IepWeekday.WEDNESDAY, IepWeekday.FRIDAY], modification: true, accommodation: false, duration: { from: 20, to: null, unit: IepDurationUnit.MINUTES }, frequency: { times_from: 3, times_to: null, every: 1, per: IepFrequencyPeriod.WEEK }, location: "Resource Center", focus: "Fonik, suku kata, dan membaca kalimat pendek." },
    { name: "Pendampingan fokus dan sosial", days: [IepWeekday.TUESDAY, IepWeekday.THURSDAY], modification: false, accommodation: true, duration: { from: 30, to: null, unit: IepDurationUnit.MINUTES }, frequency: { times_from: 2, times_to: null, every: 1, per: IepFrequencyPeriod.WEEK }, location: "Kelas dan halaman bermain", focus: "Skrip sosial dan latihan bertahan pada tugas." },
    { name: "Latihan menulis", days: [IepWeekday.MONDAY, IepWeekday.THURSDAY], modification: true, accommodation: true, duration: { from: 15, to: 20, unit: IepDurationUnit.MINUTES }, frequency: { times_from: 2, times_to: null, every: 1, per: IepFrequencyPeriod.WEEK }, location: "Resource Center", focus: "Motorik halus, huruf, dan kalimat sederhana." },
  ],
  measures: { methods: ["Pengamatan", "Contoh Pekerjaan", "Portofolio"], other: "Skor mingguan 1 sampai 5 pada tiap tujuan, dicatat guru pembimbing dan dirangkum menjadi laporan bulanan.", communication: ["Laporan mingguan", "Laporan bulanan", "Obrolan harian"] },
  home: [
    { title: "Membaca bersama", text: "Luangkan 10 menit setiap malam membaca buku bergambar bersama Kirana, biarkan ia menunjuk dan membaca kata yang ia kenal." },
    { title: "Tugas kecil di rumah", text: "Beri satu tugas sederhana dengan dua langkah, misalnya menaruh piring lalu sendok, dan tandai dengan centang saat selesai." },
    { title: "Bermain dengan teman", text: "Ajak Kirana bermain dengan satu atau dua teman sebaya dan latih kalimat meminta bergabung sebelum bermain." },
  ],
};

// How the skills went, by score: what the teacher would write of a week at that level.
export const OUTCOMES: Record<Skill, string[]> = {
  read: [
    "Mengenali bunyi huruf dengan bantuan gambar, belum dapat merangkai suku kata.",
    "Merangkai suku kata terbuka bersama guru, sering tertukar antara b dan d.",
    "Membaca kata dasar dari kartu dengan satu petunjuk dari guru pada sebagian besar kartu.",
    "Membaca kata dan kalimat pendek dengan benar, masih melambat pada kata baru.",
    "Membaca kalimat sederhana dengan lancar dan menjawab pertanyaan tentang isinya tanpa bantuan.",
  ],
  focus: [
    "Meninggalkan tempat duduk beberapa kali dan membutuhkan pengingat berulang untuk kembali ke tugas.",
    "Bertahan sekitar lima menit pada tugas meja dengan bantuan timer visual dan dua pengingat.",
    "Bertahan sekitar delapan menit dengan satu atau dua pengingat verbal.",
    "Bertahan sepuluh menit pada tugas meja dan menyapa teman saat diingatkan skrip sosialnya.",
    "Menyelesaikan tugas meja sepuluh menit dan bergabung bermain dengan teman tanpa dibantu guru.",
  ],
  write: [
    "Menelusuri huruf dengan bantuan tangan guru, genggaman pensil belum stabil.",
    "Menyalin huruf dengan ukuran yang belum konsisten dan berhenti setelah satu baris.",
    "Menulis kata dasar dengan bentuk huruf yang cukup benar pada garis tiga warna.",
    "Menulis satu kalimat pendek dengan kerangka kalimat dan tulisan yang terbaca.",
    "Menulis tiga kalimat tentang pengalamannya dengan kerangka kalimat dan tulisan yang rapi.",
  ],
};

export const STRATEGY = {
  read: [["Pendekatan fonik multisensori", "Kartu kata bergambar"], ["Shared reading", "Penunjuk baris bacaan"]],
  focus: [["Visual timer dan jadwal bergambar", "Chunking tugas"], ["Skrip sosial", "Teman sebaya pendamping"]],
  write: [["Latihan motorik halus", "Buku bergaris tiga warna"], ["Kerangka kalimat", "Bercerita lisan sebelum menulis"]],
};

export const STATEMENT = {
  read: [LONG_GOALS[0]!.short_goals[0]!.statement, LONG_GOALS[0]!.short_goals[1]!.statement],
  focus: [LONG_GOALS[1]!.short_goals[0]!.statement, LONG_GOALS[1]!.short_goals[1]!.statement],
  write: [LONG_GOALS[2]!.short_goals[0]!.statement, LONG_GOALS[2]!.short_goals[1]!.statement],
};

export const NOTES = [
  { strengths: "Kirana ceria dan mau mencoba kartu kata baru bersama guru.", challenges: "Mudah teralih saat ada suara dari kelas lain.", special_note: null, home: ["Bacakan satu buku bergambar sebelum tidur.", "Biasakan Kirana menyiapkan tasnya sendiri dengan daftar bergambar."] },
  { strengths: "Mulai mengenali huruf pada nama teman-temannya.", challenges: "Huruf b dan d masih tertukar saat membaca cepat.", special_note: null, home: ["Mainkan tebak huruf pertama dari nama benda di rumah."] },
  { strengths: "Mau duduk lebih lama ketika timer visual dipakai.", challenges: "Menunggu diajak sebelum bergabung dengan permainan.", special_note: "Kirana tampak lelah setelah pelajaran olahraga dan membutuhkan jeda singkat di sudut tenang.", home: ["Pastikan Kirana cukup tidur agar siap mengikuti sesi pagi.", "Apresiasi ketika ia berani mengajak teman bermain."] },
  { strengths: "Bangga menunjukkan tulisannya dan mau memperbaiki huruf yang kurang rapi.", challenges: "Genggaman pensil masih berubah-ubah dan cepat lelah.", special_note: null, home: ["Sediakan adonan atau plastisin untuk bermain 10 menit setiap hari.", "Latih menjepit dengan penjepit jemuran kecil."] },
  { strengths: "Berani membaca kalimat pendek di depan guru pembimbing.", challenges: "Perlu waktu ekstra pada kata yang belum dikenal.", special_note: null, home: ["Baca ulang kalimat yang sama dua kali agar terasa lancar."] },
  { strengths: "Menyapa dua teman dengan skrip sosial tanpa diingatkan.", challenges: "Fokus menurun saat tugas meja lebih dari delapan menit.", special_note: null, home: ["Beri tugas rumah dua langkah dan puji setiap langkah yang selesai.", "Ajak satu teman bermain bersama di akhir pekan."] },
  { strengths: "Menceritakan akhir pekannya dengan runtut sebelum menulis.", challenges: "Ukuran huruf masih turun naik pada baris kedua.", special_note: "Kirana sempat menangis ketika tulisannya dihapus; guru menenangkan dan mengajak memperbaiki bersama.", home: ["Hargai usahanya menulis, bukan hanya kerapiannya.", "Bantu Kirana menceritakan harinya dengan kalimat 'Hari ini aku ...'."] },
  { strengths: "Membaca buku cerita level awal dengan sedikit bantuan.", challenges: "Masih melewatkan baris saat membaca tanpa penunjuk.", special_note: null, home: ["Pakai penggaris sebagai penunjuk baris saat membaca di rumah."] },
  { strengths: "Bermain bersama kelompok kecil selama istirahat tanpa didampingi guru.", challenges: "Sulit berhenti saat permainan berganti aktivitas.", special_note: null, home: ["Latih transisi dengan aba-aba 'lima menit lagi' sebelum berganti kegiatan."] },
  { strengths: "Menulis dua kalimat dengan kerangka kalimat dan membacakannya sendiri.", challenges: "Ejaan kata baru masih perlu dicek bersama guru.", special_note: null, home: ["Dampingi Kirana menulis satu kalimat tentang kegiatan hari ini."] },
  { strengths: "Menyelesaikan tugas meja tanpa meninggalkan tempat duduk.", challenges: "Mudah lelah menjelang akhir pekan.", special_note: null, home: ["Atur waktu istirahat yang cukup di akhir pekan."] },
  { strengths: "Percaya diri membaca kalimat sederhana dan menjawab pertanyaan guru.", challenges: "Kecepatan membaca masih perlu dilatih agar lebih lancar.", special_note: null, home: ["Baca bergantian dengan Kirana, satu kalimat satu orang."] },
];

// One for each month of a semester, in their order; {month} is the name of the month it is written for.
export const MONTHS = [
  {
    narrative:
      "Bulan pertama semester ini kami habiskan untuk mengenal cara belajar Kirana. Kirana tampak ceria dan mau mencoba kegiatan baru selama ia tahu langkah-langkahnya. Pada area membaca, Kirana mengenali bunyi sebagian besar huruf dengan bantuan gambar, tetapi merangkai suku kata masih memerlukan pendampingan penuh.\n\nPada area fokus dan interaksi sosial, Kirana mudah teralih ketika kelas ramai dan cenderung menunggu diajak sebelum bergabung bermain. Penggunaan timer visual dan jadwal bergambar mulai membantunya memahami kapan tugas selesai. Di area menulis, genggaman pensil belum stabil sehingga latihan motorik halus menjadi fokus utama bulan depan.",
    recommendations: ["Akan sangat baik apabila Bapak/Ibu membacakan satu buku bergambar sebelum tidur dan membiarkan Kirana menunjuk huruf yang ia kenal.", "Akan sangat baik apabila Bapak/Ibu menyiapkan jadwal pagi bergambar di rumah agar Kirana terbiasa dengan urutan kegiatan.", "Akan sangat baik apabila Bapak/Ibu menyediakan adonan atau plastisin untuk bermain 10 menit setiap hari guna menguatkan genggaman tangan."],
  },
  {
    narrative:
      "Pada bulan ini Kirana mulai merangkai suku kata terbuka bersama guru dan lebih sering mencoba membaca kartu kata sendiri. Huruf yang bentuknya mirip, terutama b dan d, masih tertukar, sehingga kami mempertahankan pendekatan fonik multisensori dan sesi pendek yang diulang.\n\nKirana mampu bertahan pada tugas meja sedikit lebih lama ketika timer visual dipakai, dan ia mulai menyapa teman yang sudah ia kenal. Kami masih memantau kelelahan setelah pelajaran padat; jeda singkat di sudut tenang terbukti membantunya kembali fokus.",
    recommendations: ["Akan sangat baik apabila Bapak/Ibu memainkan tebak huruf pertama dari nama benda di rumah untuk membantu Kirana membedakan b dan d.", "Akan sangat baik apabila Bapak/Ibu mengapresiasi keberanian Kirana mengajak teman bermain dan mengulang kalimat ajakannya di rumah.", "Akan sangat baik apabila Bapak/Ibu memastikan Kirana tidur cukup pada malam hari agar siap mengikuti sesi pagi."],
  },
  {
    narrative:
      "{month} menjadi bulan yang penuh kemajuan. Kirana membaca kata dasar dari kartu dengan sedikit petunjuk dan mulai membaca kalimat pendek dengan dampingan guru pembimbing. Kepercayaan dirinya bertumbuh; ia berani menunjukkan tulisannya dan mau memperbaiki huruf yang kurang rapi.\n\nPada area fokus, Kirana bertahan sekitar delapan sampai sepuluh menit dengan satu pengingat. Genggaman pensil masih berubah-ubah sehingga kami melanjutkan latihan motorik halus dan buku bergaris tiga warna. Tujuan membaca kata dasar sudah tercapai bulan ini, dan kami melanjutkan ke kalimat sederhana.",
    recommendations: ["Akan sangat baik apabila Bapak/Ibu memuji usaha Kirana menulis, bukan hanya kerapian tulisannya, agar ia tetap berani mencoba.", "Akan sangat baik apabila Bapak/Ibu melatih menjepit dengan penjepit jemuran kecil beberapa menit setiap hari.", "Akan sangat baik apabila Bapak/Ibu membaca ulang kalimat yang sama dua kali bersama Kirana agar membaca terasa lancar."],
  },
  {
    narrative:
      "Memasuki bulan {month}, fokus kami berpindah ke membaca kalimat sederhana, bergabung bermain tanpa dibantu, dan menulis dengan kerangka kalimat. Kirana membaca kalimat pendek dengan benar, walau masih melambat pada kata baru, dan ia mulai menjawab pertanyaan tentang isi bacaan.\n\nDi area sosial, Kirana menyapa dua teman dengan skrip sosial tanpa diingatkan dan bermain bersama kelompok kecil saat istirahat. Menulis dua kalimat dengan kerangka kalimat mulai terlihat, meskipun ejaan kata baru masih perlu dicek bersama guru dan ukuran huruf pada baris kedua belum konsisten.",
    recommendations: ["Akan sangat baik apabila Bapak/Ibu memakai penggaris sebagai penunjuk baris saat membaca bersama Kirana di rumah.", "Akan sangat baik apabila Bapak/Ibu mengajak satu teman sebaya bermain di akhir pekan dan membantu Kirana memakai kalimat ajakannya.", "Akan sangat baik apabila Bapak/Ibu mendampingi Kirana menulis satu kalimat tentang kegiatan hari ini dengan kerangka 'Hari ini aku ...'.", "Akan sangat baik apabila Bapak/Ibu melatih transisi dengan aba-aba 'lima menit lagi' sebelum berganti kegiatan."],
  },
  {
    narrative:
      "Pada bulan {month} Kirana tampil semakin mandiri. Ia membaca kalimat sederhana dengan lancar pada sebagian besar kesempatan dan menjawab pertanyaan tentang isinya, serta menyelesaikan tugas meja sepuluh menit tanpa meninggalkan tempat duduk. Ia juga bergabung bermain bersama kelompok kecil tanpa didampingi guru.\n\nArea yang masih perlu diperkuat adalah kecepatan membaca dan kerapian tulisan saat harus menulis lebih dari satu baris. Kami akan mempertahankan dukungan kerangka kalimat dan sesi motorik halus menjelang akhir semester.",
    recommendations: ["Akan sangat baik apabila Bapak/Ibu membaca bergantian dengan Kirana, satu kalimat satu orang, untuk melatih kelancaran.", "Akan sangat baik apabila Bapak/Ibu mengatur waktu istirahat yang cukup di akhir pekan agar Kirana tidak mudah lelah.", "Akan sangat baik apabila Bapak/Ibu merayakan kemajuan Kirana dengan membiarkannya membacakan satu cerita pendek untuk keluarga."],
  },
  {
    narrative:
      "Bulan terakhir semester ini kami pakai untuk menguatkan yang sudah dicapai. Kirana membaca satu cerita pendek dengan lancar dan menceritakan kembali isinya, serta bertahan pada tugas meja sampai selesai dengan jadwal bergambarnya sendiri.\n\nPada area menulis, Kirana menulis tiga kalimat tentang pengalamannya dengan kerangka kalimat dan memeriksa ulang ejaannya bersama guru. Kecepatan menulis masih berkembang, dan kami menyiapkan latihan pendek agar kemampuannya terjaga selama libur.",
    recommendations: ["Akan sangat baik apabila Bapak/Ibu tetap membaca bersama Kirana sepuluh menit setiap hari selama libur.", "Akan sangat baik apabila Bapak/Ibu memberi Kirana kesempatan bermain dengan teman sebaya di sekitar rumah."],
  },
];

// What the teacher says of each goal at the middle of the semester: how it began, what was done, where it stands and what is still to grow.
export const GOAL_NOTES: Record<Skill, string> = {
  read: "Pada awal semester Kirana baru mengenali bunyi huruf dengan bantuan gambar dan belum dapat merangkai suku kata, sehingga membaca instruksi tugas masih bergantung pada guru.\nKirana dibimbing melalui pendekatan fonik multisensori dan kartu kata bergambar dalam sesi pendek setiap hari, dengan pengulangan yang menyenangkan.\nPerkembangan saat ini menunjukkan arah yang positif: Kirana membaca kata dasar dari kartu dengan benar dan mulai membaca kalimat pendek dengan sedikit petunjuk. Area yang masih perlu dikuatkan adalah ketepatan pada huruf yang bentuknya mirip (b dan d) serta kelancaran pada kata baru.",
  focus: "Di awal semester Kirana mudah teralih saat kelas ramai dan menunggu diajak sebelum bergabung bermain, sehingga tugas meja sering belum selesai pada waktunya.\nGuru memakai timer visual, jadwal bergambar, dan skrip sosial yang dilatih lewat bermain peran, serta menunjuk satu teman sebaya sebagai pendamping.\nSaat ini Kirana mampu bertahan pada tugas meja sekitar sepuluh menit dengan satu pengingat dan mulai menyapa teman tanpa diingatkan. Area yang masih menjadi tantangan adalah menjaga fokus saat suasana sangat ramai dan berpindah dari satu aktivitas ke aktivitas lain.",
  write: "Pada awal semester genggaman pensil Kirana belum stabil, bentuk dan ukuran hurufnya belum konsisten, dan ia cepat lelah ketika harus menulis lebih dari satu baris.\nKirana berlatih motorik halus sebelum menulis, memakai buku bergaris tiga warna, dan menceritakan idenya secara lisan lebih dulu sebelum menuliskannya dengan kerangka kalimat.\nPerkembangan terkini menunjukkan Kirana dapat menulis kata dasar dengan bentuk huruf yang cukup benar dan satu kalimat pendek yang terbaca. Area yang masih perlu dikembangkan adalah konsistensi ukuran huruf pada baris kedua dan ejaan kata baru.",
};

// What the teacher writes of the middle of the semester, over the notes of each goal.
export const MID_NARRATIVE = "Kirana mengikuti pembelajaran dengan lebih mandiri sejak awal semester. Ia mulai menyapa teman dan meminta jeda dengan kartu tanpa diingatkan. Tiga bulan ke depan kami memperkuat langkah ini di kelas dan di rumah.";
export const MID_RECOMMENDATIONS = [
  "Akan sangat baik apabila Bapak/Ibu melanjutkan kebiasaan membaca bersama sepuluh menit setiap malam dan membiarkan Kirana menunjuk kata yang ia kenal.",
  "Akan sangat baik apabila Bapak/Ibu memberi satu tugas rumah dua langkah dan memuji setiap langkah yang selesai.",
  "Akan sangat baik apabila Bapak/Ibu melanjutkan latihan menjepit dan bermain adonan untuk menjaga kekuatan genggaman tangan.",
  "Akan sangat baik apabila Bapak/Ibu mengajak Kirana bermain dengan satu atau dua teman sebaya secara berkala.",
];
export const SEMESTER_NARRATIVE =
  "Semester ini Kirana tumbuh dari anak yang membutuhkan pendampingan penuh menjadi anak yang mulai mandiri dalam membaca, bertahan pada tugas, dan bergabung bersama teman. Ia kini membaca kalimat sederhana dengan lancar, menyelesaikan tugas meja sepuluh menit, menyapa teman tanpa diingatkan, dan menulis dua sampai tiga kalimat dengan kerangka kalimat.\n\nDukungan yang paling berpengaruh adalah pendekatan fonik multisensori, timer visual, skrip sosial, dan kerangka kalimat. Pada semester berikutnya kami merekomendasikan melanjutkan dukungan membaca, memperluas kerja kelompok, dan mengurangi bantuan menulis secara bertahap.";
export const SEMESTER_RECOMMENDATIONS = [
  "Akan sangat baik apabila Bapak/Ibu mempertahankan rutinitas membaca bersama di rumah selama libur semester agar kemampuan Kirana tidak menurun.",
  "Akan sangat baik apabila Bapak/Ibu memberi kesempatan Kirana bermain bersama teman sebaya selama liburan untuk menjaga keterampilan sosialnya.",
  "Akan sangat baik apabila Bapak/Ibu mengajak Kirana menulis catatan singkat tentang kegiatan liburan dengan kerangka kalimat yang sudah ia kenal.",
];
