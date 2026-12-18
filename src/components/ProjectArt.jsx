import "../styles/project-art.css";

// Ilustrasi garis untuk proyek tanpa gambar. Kelas: "soft" = panel berisi, "flow" = garis data
// yang mengalir, "blink" = lampu indikator. Titik (circle) memakai warna aksen.
export const PROJECT_ARTS = [
  ["network", "Jaringan"],
  ["security", "Keamanan"],
  ["web", "Website"],
  ["server", "Server"],
  ["cloud", "Cloud"],
  ["mobile", "Aplikasi HP"],
  ["database", "Database"],
  ["monitoring", "Monitoring"]
];

const ARTS = {
  network: (
    <>
      <path className="flow" d="M34 30C54 38 60 52 80 60M80 60c18-14 30-22 48-28M80 60c-6 18-18 28-38 34M80 60c14 12 22 22 40 30" />
      <rect className="soft" pathLength="1" x="66" y="48" width="28" height="24" rx="6" />
      <path pathLength="1" d="M72 56h16M72 64h10" />
      <circle cx="34" cy="30" r="7" /><circle cx="128" cy="32" r="6" />
      <circle cx="40" cy="94" r="6" /><circle className="blink" cx="120" cy="90" r="7" />
    </>
  ),
  security: (
    <>
      <path className="soft" pathLength="1" d="M80 12c22 8 38 9 46 9 0 38-12 66-46 86-34-20-46-48-46-86 8 0 24-1 46-9z" />
      <rect pathLength="1" x="64" y="56" width="32" height="26" rx="5" />
      <path pathLength="1" d="M70 56v-8a10 10 0 0 1 20 0v8" />
      <circle className="blink" cx="80" cy="68" r="4.5" />
      <path className="flow" d="M10 70h30M120 70h30" />
    </>
  ),
  web: (
    <>
      <rect className="soft" pathLength="1" x="18" y="16" width="96" height="66" rx="10" />
      <path pathLength="1" d="M18 30h96" />
      <circle cx="28" cy="23" r="2.6" /><circle cx="37" cy="23" r="2.6" /><circle className="blink" cx="46" cy="23" r="2.6" />
      <path pathLength="1" d="M30 44h40M30 54h28M30 64h34" />
      <rect className="soft" pathLength="1" x="96" y="44" width="46" height="62" rx="9" />
      <path pathLength="1" d="M104 60h30M104 70h20M112 96h14" />
    </>
  ),
  server: (
    <>
      <rect className="soft" pathLength="1" x="40" y="14" width="80" height="26" rx="6" />
      <rect className="soft" pathLength="1" x="40" y="46" width="80" height="26" rx="6" />
      <rect className="soft" pathLength="1" x="40" y="78" width="80" height="26" rx="6" />
      <path pathLength="1" d="M52 27h30M52 59h30M52 91h30" />
      <circle className="blink" cx="106" cy="27" r="3.5" /><circle cx="106" cy="59" r="3.5" /><circle className="blink" cx="106" cy="91" r="3.5" />
      <path className="flow" d="M10 59h30M120 59h30" />
    </>
  ),
  cloud: (
    <>
      <path className="soft" pathLength="1" d="M46 74a20 20 0 0 1 2-40 28 28 0 0 1 52-6 22 22 0 0 1 14 46z" />
      <path className="flow" d="M60 74v30M80 74v30M100 74v30" />
      <circle cx="60" cy="106" r="5" /><circle className="blink" cx="80" cy="106" r="5" /><circle cx="100" cy="106" r="5" />
      <path pathLength="1" d="M66 52l10 8 18-16" />
    </>
  ),
  mobile: (
    <>
      <rect className="soft" pathLength="1" x="54" y="8" width="52" height="104" rx="12" />
      <path pathLength="1" d="M54 22h52M54 94h52M74 102h12" />
      <rect pathLength="1" x="62" y="30" width="36" height="22" rx="4" />
      <path pathLength="1" d="M62 62h36M62 72h24M62 82h30" />
      <circle className="blink" cx="80" cy="15" r="2.5" />
      <path className="flow" d="M18 40c14 0 20 10 36 10M106 70c16 0 22 12 36 12" />
      <circle cx="18" cy="40" r="5" /><circle cx="142" cy="82" r="5" />
    </>
  ),
  database: (
    <>
      <path className="soft" pathLength="1" d="M44 26v68c0 8 16 14 36 14s36-6 36-14V26" />
      <path className="soft" pathLength="1" d="M44 26c0-8 16-14 36-14s36 6 36 14-16 14-36 14-36-6-36-14z" />
      <path pathLength="1" d="M44 49c0 8 16 14 36 14s36-6 36-14M44 72c0 8 16 14 36 14s36-6 36-14" />
      <circle className="blink" cx="104" cy="60" r="3.5" /><circle cx="104" cy="83" r="3.5" />
      <path className="flow" d="M116 40h32M12 80h32" />
    </>
  ),
  monitoring: (
    <>
      <rect className="soft" pathLength="1" x="14" y="12" width="132" height="84" rx="10" />
      <path pathLength="1" d="M66 96l-6 14h40l-6-14" />
      <path pathLength="1" d="M28 76h104" />
      <path className="flow" d="M28 64l18-14 16 10 20-26 18 16 14-8 18 6" />
      <circle cx="82" cy="34" r="4" /><circle className="blink" cx="114" cy="42" r="4" />
    </>
  )
};

function ProjectArt({ art }) {
  return (
    <svg className="project-art" viewBox="0 0 160 120" aria-hidden="true">
      {ARTS[art] || ARTS.network}
    </svg>
  );
}

export default ProjectArt;
