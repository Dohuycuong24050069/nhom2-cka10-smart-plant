// src/mock/plantImages.js
function encodeSvg(svg) {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createPlantFrameSvg(plant = 'chili', diseaseKey = null) {
  const isChili = plant === 'chili';
  const bg = isChili ? '#14331d' : '#1f291e';

  const leaves = isChili
    ? `
      <ellipse cx="220" cy="180" rx="115" ry="52" transform="rotate(-18 220 180)" fill="#22763c" stroke="#14532d" stroke-width="3"/>
      <line x1="120" y1="210" x2="318" y2="148" stroke="#4ade80" stroke-width="2" opacity="0.6"/>
      <ellipse cx="395" cy="215" rx="105" ry="48" transform="rotate(22 395 215)" fill="#1e6b36" stroke="#14532d" stroke-width="3"/>
      <line x1="300" y1="175" x2="485" y2="250" stroke="#4ade80" stroke-width="2" opacity="0.6"/>
      <ellipse cx="310" cy="120" rx="85" ry="40" transform="rotate(6 310 120)" fill="#298a47" stroke="#14532d" stroke-width="2"/>
      <path d="M295,245 Q310,305 290,340 Q278,315 280,255 Z" fill="#dc2626"/>
    `
    : `
      <rect x="80" y="270" width="480" height="70" rx="12" fill="#3f3f46" opacity="0.5"/>
      <path d="M160,300 Q170,210 155,130" stroke="#ecfccb" stroke-width="10" fill="none" stroke-linecap="round"/>
      <path d="M230,300 Q245,195 225,110" stroke="#f7fee7" stroke-width="11" fill="none" stroke-linecap="round"/>
      <path d="M310,300 Q300,200 325,120" stroke="#ecfccb" stroke-width="10" fill="none" stroke-linecap="round"/>
      <path d="M390,300 Q410,205 385,125" stroke="#f7fee7" stroke-width="11" fill="none" stroke-linecap="round"/>
      <path d="M465,300 Q450,215 475,140" stroke="#ecfccb" stroke-width="9" fill="none" stroke-linecap="round"/>
      <ellipse cx="152" cy="125" rx="14" ry="8" fill="#84cc16"/>
      <ellipse cx="222" cy="105" rx="15" ry="8" fill="#a3e635"/>
      <ellipse cx="328" cy="115" rx="14" ry="8" fill="#84cc16"/>
      <ellipse cx="385" cy="120" rx="15" ry="8" fill="#a3e635"/>
    `;

  let spot = '';
  if (diseaseKey === 'than_thu' || diseaseKey === 'dom_la_vi_khuan') {
    spot = `
      <circle cx="230" cy="175" r="16" fill="#78350f" opacity="0.85"/>
      <circle cx="230" cy="175" r="8" fill="#451a03"/>
      <circle cx="255" cy="192" r="10" fill="#92400e" opacity="0.8"/>
    `;
  } else if (diseaseKey === 'bo_tri' || diseaseKey === 'rep_muoi' || diseaseKey === 'bo_phan_trang') {
    spot = `
      <circle cx="385" cy="205" r="4" fill="#fef08a"/>
      <circle cx="398" cy="215" r="4" fill="#fef08a"/>
      <circle cx="378" cy="220" r="3.5" fill="#fde047"/>
      <circle cx="408" cy="204" r="3.5" fill="#fef08a"/>
    `;
  } else if (diseaseKey === 'sau_khoang') {
    spot = `
      <path d="M295,122 Q315,108 338,125" stroke="#a855f7" stroke-width="9" fill="none" stroke-linecap="round"/>
      <circle cx="340" cy="125" r="4" fill="#581c87"/>
    `;
  } else if (diseaseKey === 'nam_moc_trang' || diseaseKey === 'thoi_nhun') {
    spot = `
      <ellipse cx="315" cy="210" rx="34" ry="22" fill="#f8fafc" opacity="0.82"/>
      <ellipse cx="328" cy="220" rx="22" ry="15" fill="#e2e8f0" opacity="0.85"/>
    `;
  }

  return encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
      <defs>
        <radialGradient id="g" cx="50%" cy="45%" r="65%">
          <stop offset="0%" stop-color="#1e462a"/>
          <stop offset="100%" stop-color="${bg}"/>
        </radialGradient>
      </defs>
      <rect width="640" height="360" fill="url(#g)"/>
      <g opacity="0.12" stroke="#86efac" stroke-width="1">
        <line x1="0" y1="90" x2="640" y2="90"/>
        <line x1="0" y1="180" x2="640" y2="180"/>
        <line x1="0" y1="270" x2="640" y2="270"/>
        <line x1="160" y1="0" x2="160" y2="360"/>
        <line x1="320" y1="0" x2="320" y2="360"/>
        <line x1="480" y1="0" x2="480" y2="360"/>
      </g>
      ${leaves}
      ${spot}
      <text x="16" y="344" fill="#94a3b8" font-family="monospace" font-size="12">CAM-01 • YOLOv8-nano • ${isChili ? 'CHILI_PLOT' : 'MUNGBEAN_TRAY'} (Dữ liệu mô phỏng)</text>
    </svg>
  `);
}
