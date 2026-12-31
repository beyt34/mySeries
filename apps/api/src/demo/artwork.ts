// Örnek dizilerin afişleri, geniş görselleri ve platform logoları. Hepsi metin olarak üretilen SVG'dir;
// dosya, yazı tipi ya da ağ gerekmez.

/**
 * Bir dizinin görsel dünyası. Sahne 1600x900 birimdir ve x ekseninin sıfırı ortadadır:
 * afiş ortadaki 600 birimi, geniş görsel iki yanını da gösterir.
 */
interface Scene {
  ground: string;
  ink: string;
  /** Adın yazıldığı yer; kompozisyon o üçte biri boş bırakır. */
  title: 'top' | 'bottom';
  drawing: string[];
}

const rect = (x: number, y: number, width: number, height: number, fill: string, radius = 0) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"/>`;
const circle = (x: number, y: number, r: number, fill: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const ring = (x: number, y: number, r: number, color: string, width: number) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
const line = (d: string, color: string, width: number, dash = 'none') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" ` +
  'stroke-linecap="round" stroke-linejoin="round"/>';
const group = (transform: string, ...parts: string[]) => `<g transform="${transform}">${parts.join('')}</g>`;
const faded = (opacity: number, ...parts: string[]) => `<g opacity="${opacity}">${parts.join('')}</g>`;
const times = (count: number, draw: (i: number) => string) => Array.from({ length: count }, (_, i) => draw(i)).join('');

function star(x: number, y: number, points: number, outer: number, inner: number, fill: string): string {
  const corners = Array.from({ length: points * 2 }, (_, i) => {
    const radius = i % 2 ? inner : outer;
    const angle = (i * Math.PI) / points;
    return `${Math.round(x + radius * Math.sin(angle))},${Math.round(y - radius * Math.cos(angle))}`;
  });
  return `<polygon points="${corners.join(' ')}" fill="${fill}"/>`;
}

/** Yumuşak kenarlı kapalı eğri; iç içe çizilince eşyükselti çizgisi olur. */
function blob(x: number, y: number, radius: number, turn: number): string {
  const corner = (i: number) => {
    const angle = (i * Math.PI) / 8;
    const r = radius * (1 + 0.16 * Math.sin(3 * angle + turn) + 0.07 * Math.cos(5 * angle));
    return { x: Math.round(x + r * Math.cos(angle)), y: Math.round(y + r * Math.sin(angle) * 0.8) };
  };
  const middle = (i: number) => {
    const [a, b] = [corner(i), corner(i + 1)];
    return `${(a.x + b.x) / 2} ${(a.y + b.y) / 2}`;
  };
  return `M${middle(-1)}${times(16, (i) => `Q${corner(i).x} ${corner(i).y} ${middle(i)}`)}Z`;
}

/** Pencerede görünen baş ve omuz; y, pencerenin alt kenarıdır. */
const bust = (x: number, y: number, fill: string) =>
  circle(x, y - 37, 13, fill) + shape(`M${x - 26} ${y}Q${x} ${y - 32} ${x + 26} ${y}Z`, fill);

const cloud = (x: number, y: number, fill: string) =>
  rect(x - 90, y - 10, 180, 50, fill, 25) + circle(x - 30, y - 14, 42, fill) + circle(x + 28, y - 26, 52, fill);

const SCENES = {
  /** Kızıl ayın önünden geçen son vapur. */
  ferry() {
    const [sky, sea, cream, red] = ['#14404a', '#0b242b', '#f4e6c8', '#e2542d'];
    const skyline = [34, 58, 26, 80, 48, 96, 40, 66, 30];
    return {
      ground: sky,
      ink: cream,
      title: 'top',
      drawing: [
        circle(70, 530, 165, red),
        ...skyline.map((h, i) => rect(i * 52 - 800, 650 - h, 52, h, sea) + rect(748 - i * 52, 650 - h, 52, h, sea)),
        rect(-800, 650, 1600, 250, sea),
        times(5, (i) => rect(i * 24 - 55, 700 + i * 36, 250 - i * 48, 9, red)),
        faded(
          0.3,
          circle(44, 416, 15, cream) + circle(14, 402, 21, cream),
          circle(-26, 392, 27, cream) + circle(-74, 388, 20, cream),
        ),
        rect(22, 436, 58, 64, sea),
        rect(22, 452, 58, 14, cream),
        rect(-118, 466, 90, 34, cream),
        rect(-108, 474, 70, 14, sea),
        rect(-160, 500, 320, 46, cream),
        times(8, (i) => rect(i * 36 - 142, 512, 22, 20, i === 5 ? red : sea)),
        rect(-214, 546, 428, 50, cream),
        rect(-214, 543, 428, 5, sea),
        times(11, (i) => rect(i * 36 - 196, 560, 22, 22, sea)),
        shape('M-262 596H262L226 668H-222Z', cream),
        rect(-250, 612, 498, 10, red),
      ],
    };
  },

  /** Toplantı gecesi apartman: yöneticinin dairesi boş, perdesi dışarıda. */
  windows() {
    const [mustard, shade, ink, light, red] = ['#e2a72e', '#c98a1c', '#2a2018', '#fbeec2', '#c63d2b'];
    return {
      ground: mustard,
      ink,
      title: 'top',
      drawing: [
        rect(-740, 470, 420, 430, shade),
        times(15, (i) => rect((i % 5) * 76 - 702, 510 + Math.floor(i / 5) * 110, 40, 56, mustard)),
        rect(320, 400, 400, 500, shade),
        times(20, (i) => rect(356 + (i % 4) * 90, 440 + Math.floor(i / 4) * 92, 44, 56, mustard)),
        rect(-225, 340, 450, 560, ink),
        rect(-242, 326, 484, 20, ink),
        ...[...'1011110101111010'].map((lit, i) =>
          rect((i % 4) * 100 - 185, 385 + Math.floor(i / 4) * 100, 70, 70, lit === '1' ? light : '#4a3b2c'),
        ),
        rect(15, 485, 70, 70, red),
        shape('M70 478C128 500 96 540 138 580C104 590 84 570 72 556Z', light),
        bust(-150, 455, ink),
        bust(-50, 555, ink),
        shape('M134 655V622L141 608L149 619H157L165 608L172 622V655Z', ink),
        rect(-160, 735, 22, 20, ink),
        line('M-149 735V706M-149 722L-164 704M-149 722L-134 704', ink, 5),
        rect(-42, 792, 84, 108, red),
        rect(-33, 802, 30, 98, ink),
        rect(3, 802, 30, 98, ink),
      ],
    };
  },

  /** Buluntu eşya raflarının önünde, etiketi üstünde duran kırmızı şemsiye. */
  umbrella() {
    const [sage, ink, red, ochre] = ['#d8dcc6', '#1e2b26', '#c8282d', '#e6b031'];
    return {
      ground: sage,
      ink,
      title: 'bottom',
      drawing: [
        ...[270, 560].map((y) => rect(-800, y, 440, 14, ink) + rect(360, y, 440, 14, ink)),
        rect(-690, 190, 90, 80, red) + rect(-580, 210, 120, 60, ink),
        rect(430, 200, 60, 70, ochre) + rect(500, 170, 40, 100, ink) + rect(546, 190, 40, 80, red),
        rect(-730, 440, 190, 120, ink, 12) + line('M-665 440V418H-605V440', ink, 10),
        rect(-700, 440, 14, 120, ochre) + rect(-584, 440, 14, 120, ochre),
        shape('M-500 560H-380Q-386 548 -404 546Q-408 500 -440 500T-476 546Q-494 548 -500 560Z', red),
        circle(480, 490, 70, ink) + circle(480, 490, 56, sage) + line('M480 490V452M480 490L506 504', ink, 8),
        rect(600, 480, 130, 80, ochre) + rect(656, 480, 16, 80, ink),
        rect(-4, 76, 8, 40, ink),
        line('M0 300V540A38 38 0 0 1 -76 540', ink, 13),
        shape(
          'M-225 330A225 225 0 0 1 225 330A56 42 0 0 0 112 330A56 42 0 0 0 0 330' +
            'A56 42 0 0 0 -112 330A56 42 0 0 0 -225 330Z',
          red,
        ),
        line('M0 110Q-96 190 -112 322M0 110Q96 190 112 322M0 110V322', sage, 4),
        line('M0 396Q70 390 133 447', ink, 4),
        group(
          'translate(120 500) rotate(14)',
          shape('M-62 -50L-34 -78H34L62 -50V78H-62Z', ochre),
          circle(0, -54, 9, sage),
          rect(-38, -16, 76, 8, ink) + rect(-38, 10, 76, 8, ink) + rect(-38, 36, 44, 8, ink),
        ),
      ],
    };
  },

  /** Turuncu gezegenin çevresinde tek başına dönen bakım istasyonu. */
  orbit() {
    const [space, cream, orange, teal] = ['#10191b', '#f0e7d4', '#dd6229', '#3a8f86'];
    return {
      ground: space,
      ink: cream,
      title: 'top',
      drawing: [
        times(70, (i) => circle(((i * 397) % 1600) - 800, (i * 173) % 560, 1.5 + (i % 3), cream)),
        ring(0, 1010, 560, cream, 3) + ring(0, 1010, 660, cream, 2),
        circle(0, 1010, 470, orange),
        ring(0, 1010, 418, space, 7) + ring(0, 1010, 352, space, 13) + ring(0, 1010, 272, space, 20),
        circle(-171, 372, 24, teal) + circle(-178, 366, 6, space),
        group(
          'translate(191 484) rotate(20)',
          line('M-90 0H90M0 -26V-46', cream, 5),
          rect(-92, -20, 58, 40, teal) + rect(34, -20, 58, 40, teal),
          rect(-20, -26, 40, 52, cream, 8),
          circle(0, -50, 7, orange),
        ),
      ],
    };
  },

  /** Tepelerin arasından kıvrılan tuz yolu; ucu fitil gibi yanıyor. */
  fuse() {
    const [rust, hill, dark, salt, spark] = ['#b5412a', '#742a1b', '#351711', '#f7ecd8', '#f6b93b'];
    return {
      ground: rust,
      ink: salt,
      title: 'top',
      drawing: [
        circle(190, 440, 58, salt),
        shape('M-800 560C-620 450 -480 470 -330 540S-60 600 60 540S330 440 480 500S700 560 800 500V900H-800Z', hill),
        shape('M-700 660Q-620 520 -540 660Z', salt) + shape('M-590 660Q-520 560 -450 660Z', salt),
        shape('M-800 700C-600 600 -420 610 -260 680S80 760 240 700S560 610 800 690V900H-800Z', dark),
        shape(
          'M-150 900C-130 800 120 800 130 735C138 690 -90 690 -84 628C-80 590 10 580 52 544' +
            'L62 548C40 590 -34 600 -36 630C-38 664 210 670 206 738C202 830 40 830 50 900Z',
          salt,
        ),
        star(57, 540, 9, 50, 17, spark) + circle(57, 540, 11, salt),
        circle(118, 498, 6, spark) + circle(4, 492, 5, spark) + circle(92, 472, 4, spark) + circle(34, 462, 5, spark),
      ],
    };
  },

  /** Işığın altında suflör kutusu: iki göz ve yarım kalmış bir fısıltı. */
  stage() {
    const [dark, cream, curtain, fold, gold] = ['#2b0b13', '#f6e6c2', '#a01f33', '#7c1526', '#dba43f'];
    return {
      ground: dark,
      ink: cream,
      title: 'bottom',
      drawing: [
        rect(-800, 640, 1600, 260, '#4d131f'),
        shape('M-26 0L-150 640A150 30 0 0 0 150 640L26 0Z', cream),
        times(14, (i) => {
          const color = i % 2 ? curtain : fold;
          return rect(i * 45 - 800, 0, 45, 640, color) + rect(755 - i * 45, 0, 45, 640, color);
        }),
        rect(-800, 626, 630, 14, gold) + rect(170, 626, 630, 14, gold),
        times(11, (i) => circle(i * 150 - 750, 0, 95, curtain) + ring(i * 150 - 750, 0, 95, gold, 6)),
        rect(-72, 478, 144, 72, dark, 36) + shape('M14 540L42 584L52 536Z', dark),
        circle(-34, 514, 8, cream) + circle(0, 514, 8, cream) + circle(34, 514, 8, cream),
        shape('M-78 700V668A78 78 0 0 1 78 668V700Z', gold) + shape('M-56 700V672A56 56 0 0 1 56 672V700Z', dark),
        circle(-20, 664, 10, cream) + circle(20, 664, 10, cream) + circle(-17, 666, 4, dark) + circle(23, 666, 4, dark),
      ],
    };
  },

  /** Dağ başındaki rasat kutusu, tepesinde yelkovan. */
  station() {
    const [sky, ink, sun, white] = ['#bfd8d4', '#173a40', '#f2b52b', '#fbf8ee'];
    return {
      ground: sky,
      ink,
      title: 'top',
      drawing: [
        circle(0, 590, 205, sun),
        cloud(-600, 400, white) + cloud(-470, 620, white) + cloud(-205, 480, white),
        cloud(215, 600, white) + cloud(540, 360, white) + cloud(660, 600, white),
        shape('M-800 820Q-420 700 0 790T800 760V900H-800Z', ink),
        line('M-84 700L-104 900M84 700L104 900M-94 800H94', white, 12),
        rect(-110, 530, 220, 180, white),
        times(7, (i) => rect(-92, 552 + i * 22, 184, 9, ink)),
        rect(-6, 530, 12, 180, white),
        shape('M-140 532L0 476L140 532Z', ink),
        line('M0 480V396M-74 412H70', ink, 8),
        shape('M66 390L108 412L66 434Z', ink) + shape('M-66 412L-96 388H-120L-98 412L-120 436H-96Z', ink),
      ],
    };
  },

  /** Şafakta zirve; yamaçta tek ışığı yanan dağ evi. */
  avalanche() {
    const [dawn, far, near, snow, orange] = ['#f3c9a5', '#8398a1', '#1f3038', '#ffffff', '#ef6a23'];
    return {
      ground: dawn,
      ink: snow,
      title: 'bottom',
      drawing: [
        circle(158, 232, 74, orange),
        shape(
          'M-800 420L-640 300L-540 380L-420 250L-300 400L-200 320L-80 430L0 380L160 440L300 300L420 400' +
            'L560 260L690 370L800 290V700H-800Z',
          far,
        ),
        shape('M20 110L-400 640H470Z', near),
        shape('M20 110L-196 383L-140 372L-96 430L-40 366L-8 440L28 360Z', snow),
        shape('M20 110L28 360L66 312L100 346L128 290L173 290Z', '#c9d6da'),
        line('M-118 548Q-84 482 -14 466', orange, 9, '1 24'),
        rect(-232, 508, 84, 70, '#0e1a1f') + rect(-206, 526, 30, 24, orange),
        shape('M-250 514L-190 468L-130 514Z', snow),
        shape('M-800 600C-560 500 -380 520 -200 560S160 600 300 540S640 500 800 560V900H-800Z', '#14232a'),
      ],
    };
  },

  /** Kızaktaki geminin pruvası, üstünde vinçler. */
  shipyard() {
    const [concrete, ink, oxide, steel] = ['#e4dccb', '#1f2326', '#b5382a', '#8aa0a3'];
    const crane = (x: number, scale: string) =>
      group(
        `translate(${x} 0) scale(${scale})`,
        line('M0 900V345M-62 380H232M0 345L-62 380M0 345L232 380M176 380V400', steel, 9),
        rect(-86, 380, 42, 36, steel) + rect(142, 400, 68, 12, steel),
      );
    const worker = (x: number) => circle(x, 846, 8, ink) + rect(x - 7, 856, 14, 44, ink, 5);
    return {
      ground: concrete,
      ink,
      title: 'top',
      drawing: [
        crane(-262, '1 1') + crane(-660, '1 1') + crane(700, '-1.25 1.25') + crane(470, '1 1'),
        shape('M-800 900V740L-740 690V740L-680 690V740L-620 690V740L-560 690V740L-500 690V900Z', steel),
        shape('M0 420L-215 452C-205 640 -110 760 -26 900H26C110 760 205 640 215 452Z', oxide),
        shape('M0 420L-215 452C-210 537 -189 607 -159 672H159C189 607 210 537 215 452Z', ink),
        shape('M-159 668H159L154 682H-154Z', concrete),
        faded(0.14, shape('M0 420L215 452C205 640 110 760 26 900H0Z', '#ffffff')),
        line('M0 424V896', concrete, 3),
        ...[-95, 95].map(
          (x) => circle(x, 536, 13, concrete) + line(`M${x} 548V590M${x - 18} 576Q${x} 604 ${x + 18} 576`, concrete, 6),
        ),
        line('M-300 900L-128 726M-210 900L-92 784M300 900L128 726M210 900L92 784', ink, 12),
        ...[-420, -236, -168, 186, 214, 520].map(worker),
      ],
    };
  },

  /** Hiçbir kayıtta olmayan köye varan kesik çizgi. */
  map() {
    const [paper, ink, contour, river, red] = ['#eadfc6', '#33271c', '#b98a55', '#3e7472', '#c43f26'];
    const hill = (x: number, y: number, rings: number) =>
      times(rings, (i) => line(blob(x, y, 36 + i * 40, i * 0.3), contour, i % 4 === 3 ? 6 : 3));
    return {
      ground: paper,
      ink,
      title: 'bottom',
      drawing: [
        faded(
          0.2,
          times(9, (i) => rect(i * 200 - 801, 0, 2, 580, ink)),
          times(3, (i) => rect(-800, 144 + i * 145, 1600, 2, ink)),
        ),
        hill(-120, 250, 5) + hill(236, 440, 3) + hill(-660, 320, 5) + hill(620, 230, 6),
        line(
          'M-800 500C-560 550 -420 460 -290 480S10 500 70 430S130 320 210 270S420 200 480 480S680 640 800 600',
          river,
          12,
        ),
        line('M-320 90C-240 200 -290 330 -190 400S-60 400 -36 336', red, 12, '1 27'),
        line('M-34 272L14 320M14 272L-34 320', red, 14),
        rect(-800, 536, 1600, 364, paper),
        rect(-800, 536, 1600, 6, ink) + rect(-800, 550, 1600, 2, ink),
        rect(-742, 800, 304, 18, ink) + times(3, (i) => rect(i * 100 - 690, 802, 50, 14, paper)),
        ring(640, 740, 84, ink, 3) + star(640, 740, 4, 104, 22, ink) + circle(640, 740, 9, paper),
      ],
    };
  },

  /** Ortadan kesilmiş turunçlar. */
  citrus() {
    const [grove, cream, orange, leaf] = ['#1d4a38', '#fbe9c6', '#f28a1e', '#7da453'];
    const half = (x: number, y: number, r: number) =>
      group(
        `translate(${x} ${y}) scale(${r / 100})`,
        circle(0, 0, 100, orange) + circle(0, 0, 88, cream),
        times(10, (i) => group(`rotate(${i * 36})`, shape('M0 -8L-20 -66Q0 -94 20 -66Z', orange))),
      );
    const leafAt = (x: number, y: number, turn: number) =>
      group(
        `translate(${x} ${y}) rotate(${turn})`,
        shape('M0 0C30 -70 110 -80 160 -50C130 10 60 40 0 0Z', leaf),
        line('M4 -2Q70 -30 148 -48', grove, 4),
      );
    return {
      ground: grove,
      ink: cream,
      title: 'top',
      drawing: [
        leafAt(112, 420, 0) + leafAt(-560, 190, -60) + leafAt(690, 270, 20) + leafAt(-470, 560, 160),
        half(0, 610, 215) + half(-290, 880, 120) + half(300, 890, 100),
        half(-540, 350, 160) + half(560, 420, 185) + half(-660, 740, 120),
        circle(690, 770, 96, orange) + star(690, 712, 5, 22, 9, leaf),
      ],
    };
  },

  /** Kuş bakışı boş plaj: tek şemsiye, tek havlu, üstünde tutanak defteri. */
  beach() {
    const [sand, ink, sea, coral, cream] = ['#f1d6a2', '#12464a', '#2c9396', '#ef6a4c', '#fff5dd'];
    const shadow = '#d8b87b';
    const shore = (y: number) => `M-800 ${y}${'q25 -34 50 0t50 0'.repeat(16)}V900H-800Z`;
    return {
      ground: sand,
      ink,
      title: 'top',
      drawing: [
        shape(shore(716), cream) + shape(shore(738), sea) + shape(shore(812), '#247c80'),
        circle(-66, 526, 125, shadow) + circle(-90, 500, 125, coral),
        group(
          'translate(-90 500)',
          times(4, (i) => group(`rotate(${i * 90})`, shape('M0 0V-125A125 125 0 0 1 88.4 -88.4Z', cream))),
        ),
        circle(-90, 500, 10, ink),
        group(
          'translate(150 520) rotate(12)',
          rect(-32, -82, 88, 190, shadow) + rect(-44, -95, 88, 190, cream),
          times(4, (i) => rect(-44, i * 46 - 80, 88, 22, coral)),
          rect(-18, -26, 36, 48, ink) + times(3, (i) => rect(-10, i * 10 - 14, i === 2 ? 12 : 20, 4, cream)),
        ),
        line('M176 846H232', cream, 6) + circle(204, 834, 15, coral),
        ...[-700, -600, -500, 440, 540, 640].map(
          (x) => circle(x + 6, 486, 24, shadow) + circle(x, 480, 24, cream) + circle(x, 480, 7, coral),
        ),
      ],
    };
  },

  /** Saat kadranı gibi bir ay, önünden geçen gece treni ve bir penceresinde saatçi. */
  train() {
    const [night, cream, red, lamp, dark] = ['#233532', '#f5e9cf', '#b93a2b', '#f2c14e', '#121d1b'];
    return {
      ground: night,
      ink: cream,
      title: 'top',
      drawing: [
        times(40, (i) => circle(((i * 397) % 1600) - 800, (i * 151) % 620, 1.5 + (i % 2), cream)),
        circle(0, 540, 190, cream),
        times(12, (i) => group(`translate(0 540) rotate(${i * 30})`, rect(-4, -176, 8, i % 3 ? 16 : 32, dark))),
        line('M0 540L-79 487M0 540L100 450', dark, 12) + circle(0, 540, 13, red),
        rect(-800, 676, 1600, 16, dark) + rect(-800, 690, 1600, 120, red),
        times(20, (i) => rect(i * 80 - 784, 712, 56, 46, i % 7 === 3 ? dark : lamp)),
        group('translate(-36 758) scale(0.8)', bust(0, 0, dark)),
        rect(-400, 676, 8, 134, dark) + rect(320, 676, 8, 134, dark),
        rect(-800, 780, 1600, 7, cream),
        times(20, (i) => circle(i * 80 - 756, 818, 17, dark)),
        rect(-800, 835, 1600, 65, dark),
        times(40, (i) => rect(i * 40 - 800, 850, 22, 10, night)),
      ],
    };
  },

  /** Güneşin önünde mektup taşıyan leylek; aşağıda yuvasının olduğu baca. */
  stork() {
    const [sky, sun, white, ink, red, hill] = ['#7db9bf', '#f7cf52', '#fffaf0', '#23333a', '#e2502e', '#2e5a4c'];
    return {
      ground: sky,
      ink: white,
      title: 'bottom',
      drawing: [
        circle(60, 270, 180, sun),
        cloud(-560, 240, white) + cloud(-420, 430, white) + cloud(520, 170, white) + cloud(660, 380, white),
        line('M196 76q18 -16 34 0q16 -16 34 0M150 44q13 -12 25 0q12 -12 25 0', white, 6),
        line('M-700 130q18 -16 34 0q16 -16 34 0', white, 6),
        rect(176, 440, 58, 140, red) + shape('M150 436H260L244 464H166Z', ink),
        shape('M-800 590Q-400 470 0 540T800 510V900H-800Z', hill),
        group(
          'translate(-28 330)',
          line('M-120 24L-214 44M-118 30L-206 56', red, 6),
          shape('M-20 -10C-50 -90 -30 -180 40 -240C60 -160 60 -80 40 -5Z', '#dfe0d6'),
          shape('M-10 -179C3 -201 19 -222 40 -240C46 -216 50 -192 53 -168Z', ink),
          shape(
            'M-150 22C-100 -14 -40 -26 20 -18C60 -14 84 -8 100 -24C120 -44 130 -60 152 -62' +
              'C166 -62 172 -50 166 -40C150 -14 120 22 70 30C10 40 -80 40 -150 22Z',
            white,
          ),
          shape('M-50 0C-130 -60 -150 -150 -120 -230C-60 -170 0 -90 10 0Z', white),
          shape('M-133 -156C-133 -181 -129 -206 -120 -230C-102 -212 -84 -192 -67 -171Z', ink),
          shape('M160 -60L246 -44L162 -38Z', red) + circle(150, -50, 4, ink),
          line('M222 -46V-10', ink, 3) + rect(186, -10, 74, 48, white) + line('M186 -10L223 18L260 -10', red, 5),
        ),
      ],
    };
  },

  /** Dönerek inen asansör kuyusu; en dipte, planda olmayan katın ışığı. */
  elevator() {
    const [black, wall, acid, white] = ['#0f1412', '#24322d', '#cdf53b', '#f2f0e4'];
    return {
      ground: black,
      ink: white,
      title: 'bottom',
      drawing: [
        times(9, (i) =>
          group(
            `translate(0 290) rotate(${36 - i * 4}) scale(${0.74 ** i})`,
            rect(-825, -1000, 1650, 2000, i % 2 ? black : wall),
          ),
        ),
        rect(-60, 222, 120, 142, acid),
        circle(0, 268, 14, black) + rect(-14, 285, 28, 46, black, 9) + line('M-7 328V359M7 328V359', black, 10),
        shape('M222 52H262L242 86Z', acid) + shape('M222 40H262L242 6Z', wall),
      ],
    };
  },

  /** Gündüz pazarı ve altında gecedeki eşi: aynı tezgâh, meyveler kare. */
  market() {
    const [day, night, red, teal, yellow] = ['#f8f0dc', '#2b2a33', '#d8352a', '#1c8c80', '#f3b61f'];
    const stall = (color: string, pole: string, fruit: (x: number, y: number) => string) =>
      rect(-228, -200, 12, 200, pole) +
      rect(216, -200, 12, 200, pole) +
      times(7, (i) => shape(`M${i * 70 - 245} -260h70v70a35 35 0 0 1 -70 0Z`, i % 2 ? '#ffffff' : color)) +
      times(8, (i) => fruit(i * 50 - 175, -122)) +
      times(9, (i) => fruit(i * 50 - 200, -88)) +
      rect(-235, -66, 470, 66, color);
    const fruitColor = (x: number) => (x % 100 ? yellow : red);
    const round = (x: number, y: number) => circle(x, y, 23, fruitColor(x));
    const square = (x: number, y: number) => rect(x - 21, y - 21, 42, 42, fruitColor(x));
    return {
      ground: day,
      ink: night,
      title: 'top',
      drawing: [
        rect(-800, 600, 1600, 300, night),
        ...[-560, 0, 560].map(
          (x) =>
            group(`translate(${x} 600)`, stall(red, night, round)) +
            group(`translate(${x} 600) scale(1 -1)`, stall(teal, day, square)),
        ),
      ],
    };
  },

  /** Geniş delikli 45'lik, arkasında 70'lerin şeritleri. */
  record() {
    const [pink, ink, orange, cream, maroon] = ['#e58fa0', '#2a1718', '#e9622b', '#f7e7c6', '#8e2f2f'];
    const speaker = (x: number) =>
      rect(x - 115, 320, 230, 500, ink, 14) +
      circle(x, 440, 62, cream) +
      circle(x, 440, 26, ink) +
      circle(x, 655, 92, cream) +
      circle(x, 655, 40, ink);
    return {
      ground: pink,
      ink,
      title: 'top',
      drawing: [
        rect(-800, 522, 1600, 52, orange) + rect(-800, 574, 1600, 52, cream) + rect(-800, 626, 1600, 52, maroon),
        speaker(-560) + speaker(560),
        group(
          'translate(0 600)',
          circle(0, 0, 235, ink),
          times(6, (i) => ring(0, 0, 215 - i * 20, '#4d3233', 2)),
          faded(0.14, shape('M0 0L-70 -224A235 235 0 0 1 16 -234ZM0 0L70 224A235 235 0 0 1 -16 234Z', cream)),
          circle(0, 0, 92, orange) + ring(0, 0, 78, cream, 4) + circle(0, 0, 36, pink),
          rect(-40, -62, 80, 7, cream) + rect(-26, -49, 52, 6, cream),
        ),
        circle(246, 376, 34, cream) + line('M246 376L232 560L158 650', cream, 12) + circle(246, 376, 14, ink),
        group('translate(158 650) rotate(39)', rect(-12, -8, 24, 44, cream, 4)),
      ],
    };
  },

  /** Sekiz kol, sekiz iş: her kolun ucunda bir mesleğin aleti. */
  octopus() {
    const [yellow, ink, red, white, teal] = ['#ffd447', '#3a1d4d', '#ee4d5f', '#fffdf4', '#2aa79b'];
    const arms = line(
      'M-95 380C-160 360 -190 300 -250 300M-90 410C-170 420 -200 410 -262 440' +
        'M-62 430C-100 510 -160 500 -226 560M-24 440C-30 540 -80 560 -96 616',
      red,
      36,
    );
    const fish = (x: number, y: number, scale: string) =>
      group(
        `translate(${x} ${y}) scale(${scale})`,
        shape('M-40 0Q0 -34 44 0Q0 34 -40 0L-66 -22V22Z', teal) + circle(22, -5, 4, white),
      );
    return {
      ground: yellow,
      ink,
      title: 'bottom',
      drawing: [
        fish(-560, 300, '1.5') + fish(-450, 540, '1') + fish(560, 240, '-1.3 1.3') + fish(660, 520, '-1 1'),
        ...[-660, -400, -210, 196, 430, 620].map((x, i) => ring(x, 110 + (i % 3) * 24, 12 + (i % 3) * 5, white, 5)),
        arms + group('scale(-1 1)', arms),
        shape('M-135 380C-175 200 -110 100 0 100S175 200 135 380C110 450 -110 450 -135 380Z', red),
        circle(-48, 270, 32, white) + circle(48, 270, 32, white) + circle(-42, 274, 14, ink) + circle(42, 274, 14, ink),
        line('M-34 336Q0 368 34 336', ink, 9),
        shape('M-78 118Q-60 44 0 44T78 118Z', white) + rect(-70, 108, 140, 22, ink, 11) + circle(0, 86, 11, teal),
        rect(-286, 236, 72, 48, white) + line('M-286 236L-250 264L-214 236', ink, 5),
        ring(-258, 446, 27, teal, 10) + line('M-258 410V482M-294 446H-222', teal, 7),
        star(-226, 556, 5, 34, 15, white) + circle(-226, 556, 11, teal),
        ring(-96, 612, 24, ink, 8) + line('M-120 612H-72', ink, 6),
        ring(234, 284, 12, ink, 6) + ring(266, 284, 12, ink, 6) + line('M241 273L262 222M259 273L238 222', ink, 8),
        rect(220, 414, 78, 42, white, 20) + line('M242 424L252 446M262 424L272 446', ink, 5),
        rect(206, 536, 40, 48, teal) + rect(198, 528, 56, 10, ink, 4) + rect(198, 582, 56, 10, ink, 4),
        rect(62, 596, 68, 34, ink, 15) + rect(70, 603, 52, 20, teal, 9),
      ],
    };
  },

  /** Film şeridinin ortasında diyafram; aralığında biri duruyor. */
  aperture() {
    const [red, black, light] = ['#c3162b', '#141213', '#f3e9dc'];
    return {
      ground: red,
      ink: light,
      title: 'top',
      drawing: [
        rect(-800, 372, 1600, 440, black),
        times(27, (i) => rect(i * 60 - 797, 390, 34, 26, red, 6) + rect(i * 60 - 797, 768, 34, 26, red, 6)),
        rect(-740, 446, 400, 292, light) + circle(-610, 530, 38, black),
        shape('M-740 738V660H-670V610H-600V670H-530V570H-460V640H-390V690H-340V738Z', black),
        rect(340, 446, 400, 292, light) + shape('M400 738V690H450V640H500V590H640V738Z', black) + bust(590, 590, black),
        circle(0, 592, 165, light) + ring(0, 592, 176, light, 4),
        group(
          'translate(0 592)',
          times(6, (i) => group(`rotate(${i * 60})`, line('M129 -103L35 61', black, 5))),
          shape('M70 0L35 61H-35L-70 0L-35 -61H35Z', red),
          circle(0, -22, 12, black) + shape('M-20 48Q-18 -6 0 -6T20 48Z', black),
        ),
      ],
    };
  },
} satisfies Record<string, () => Scene>;

export type SceneName = keyof typeof SCENES;

const escapeXml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const FONT = 'font-family="Archivo, Arial Narrow, Arial, sans-serif" font-weight="700"';
const TITLE_WIDTH = 528;
const TITLE_HEIGHT = 300;

/** Dar ve kalın büyük harflerin yaklaşık genişliği, yazı boyunun katı olarak. */
const widthOf = (text: string) =>
  [...text].reduce((sum, char) => sum + (/[Iİ .,'’]/.test(char) ? 0.22 : /[MW]/.test(char) ? 0.69 : 0.54), 0);

function wrap(title: string, limit: number): string[] {
  const lines: string[] = [];
  for (const word of title.split(' ')) {
    const last = lines.at(-1);
    if (last && widthOf(`${last} ${word}`) <= limit) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Adı, yazı alanına sığan en büyük boyda satırlara böler. */
function layOut(title: string): { size: number; lines: string[] } {
  for (let size = 160; ; size -= 4) {
    const lines = wrap(title, TITLE_WIDTH / size);
    const fits = lines.every((text) => widthOf(text) * size <= TITLE_WIDTH);
    if (fits && lines.length * size <= TITLE_HEIGHT) return { size, lines };
  }
}

function titleText({ ink, title: place }: Scene, title: string): string {
  const { size, lines } = layOut(title);
  const firstLine = Math.round(place === 'top' ? 64 + size * 0.76 : 848 - (lines.length - 1) * size);
  const texts = lines.map((text, i) => {
    // textLength, bilgisayarda hangi yazı tipi bulunursa bulunsun satırı hesaplanan genişlikte tutar.
    const width = `textLength="${Math.round(widthOf(text) * size)}" lengthAdjust="spacingAndGlyphs"`;
    return `<text x="-264" y="${firstLine + i * size}" ${width}>${escapeXml(text)}</text>`;
  });
  return `<g ${FONT} font-size="${size}" fill="${ink}">${texts.join('')}</g>`;
}

const svg = (size: string, ...parts: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${size}>${parts.join('')}</svg>`;

/** Dikey afiş (300x450). title, afişte görünecek haliyle büyük harf gelir. */
export function posterSvg(name: SceneName, title: string): string {
  const scene: Scene = SCENES[name]();
  return svg(
    'viewBox="-300 0 600 900" width="300" height="450"',
    rect(-300, 0, 600, 900, scene.ground),
    ...scene.drawing,
    titleText(scene, title),
  );
}

/**
 * Aynı sahnenin yazısız, yatay hali (1280x720). Dizi sayfası bunu üst yarısından ince bir şerit olarak gösterir;
 * yazıya ayrılan boşluk üstteyse kadraj aşağı alınır, yoksa şeride yalnız zemin düşerdi.
 */
export function backdropSvg(name: SceneName): string {
  const scene: Scene = SCENES[name]();
  const frame = scene.title === 'top' ? '-560 270 1120 630' : '-800 0 1600 900';
  return svg(
    `viewBox="${frame}" width="1280" height="720"`,
    rect(-800, 0, 1600, 900, scene.ground),
    ...scene.drawing,
  );
}

/** Yakın çekimlerin sahnedeki yeri: sol üst köşe ve genişlik. */
const SHOTS = [
  [-320, 360, 640],
  [-700, 280, 800],
  [-100, 300, 800],
  [-420, 200, 840],
  [-180, 420, 400],
  [-780, 420, 720],
  [60, 420, 720],
] as const;
export const SHOT_COUNT = SHOTS.length;

/** Sahnenin yakın çekimi (1280x720): bölüm karesi ve dizinin öteki resimleri. */
export function shotSvg(name: SceneName, shot: number): string {
  const scene: Scene = SCENES[name]();
  const [x, y, width] = SHOTS[shot]!;
  return svg(
    `viewBox="${x} ${y} ${width} ${(width * 9) / 16}" width="1280" height="720"`,
    rect(-800, 0, 1600, 900, scene.ground),
    ...scene.drawing,
  );
}

/** Oyuncu fotoğrafı (400x600): düz zemin üstünde baş ve omuz. */
export const portraitSvg = (ground: string, ink: string, turn: number): string =>
  svg(
    'viewBox="0 0 200 300" width="400" height="600"',
    rect(0, 0, 200, 300, ground),
    group(`translate(${100 + turn * 14} 300) scale(4.4)`, bust(0, 0, ink)),
  );

/** Platform logosu (92x92): düz zemin üstünde bir iki karakterlik işaret. */
export function logoSvg(mark: string, color: string): string {
  const size = 64 - mark.length * 10;
  const place = `x="46" y="${46 + Math.round(size * 0.36)}" text-anchor="middle"`;
  return svg(
    'viewBox="0 0 92 92" width="92" height="92"',
    rect(0, 0, 92, 92, color),
    `<text ${place} ${FONT} font-size="${size}" fill="#ffffff">${escapeXml(mark)}</text>`,
  );
}
