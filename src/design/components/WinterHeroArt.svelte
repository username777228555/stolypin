<script lang="ts">
  /**
   * Авторские векторные иллюстрации для главной карточки «Русской зимы»:
   * - Гжель: зимняя сказка в духе гжельской росписи и Билибина — белокаменный пятиглавый
   *   храм с мягким лунным сиянием, резная изба с тёплыми окнами, снежные ели, ажурные
   *   фарфоровые уголки; композиция сдвинута в правую треть, чтобы не мешать тексту.
   * - Хохлома: музейная роспись по чёрному лаку с сусальным золотом — жар-цветок,
   *   земляничка, гроздь рябины, резные листья с разживкой, кудрина и золотые уголки.
   */
  interface Props {
    winter: 'gzhel' | 'khokhloma';
  }
  let { winter }: Props = $props();
</script>

{#if winter === 'gzhel'}
  <svg class="hero-svg gzhel" viewBox="0 0 360 216" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id="gz-moon-glow" cx="85%" cy="32%" r="48%">
        <stop offset="0%" stop-color="#a8d4ff" stop-opacity="0.34" />
        <stop offset="52%" stop-color="#4e8af0" stop-opacity="0.12" />
        <stop offset="100%" stop-color="#13398c" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="gz-win-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffe27a" stop-opacity="0.55" />
        <stop offset="100%" stop-color="#f5c242" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="gz-drift-1" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2962cf" stop-opacity="0.72" />
        <stop offset="100%" stop-color="#123686" stop-opacity="0.92" />
      </linearGradient>
      <linearGradient id="gz-drift-2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3a78e6" stop-opacity="0.62" />
        <stop offset="100%" stop-color="#16409c" stop-opacity="0.9" />
      </linearGradient>
    </defs>

    <!-- Мягкое морозное лунное свечение за храмом -->
    <rect width="360" height="216" fill="url(#gz-moon-glow)" />

    <!-- Изящные фарфоровые угловые завитки внутри рамки (аккуратно, без сетки-решётки) -->
    <g fill="none" stroke="#b9dbff" stroke-opacity="0.46" stroke-width="1.25" stroke-linecap="round">
      <path d="M16,42 C16,22 22,16 42,16" />
      <path d="M21,31 C21,23 23,21 31,21" stroke-opacity="0.32" />
      <path d="M16,174 C16,194 22,200 42,200" />
      <path d="M344,42 C344,22 338,16 318,16" />
      <path d="M344,174 C344,194 338,200 318,200" />
    </g>
    <g fill="#d8ecff" opacity="0.55">
      <circle cx="24" cy="24" r="1.7" /><circle cx="24" cy="192" r="1.7" />
      <circle cx="336" cy="24" r="1.7" /><circle cx="336" cy="192" r="1.7" />
    </g>

    <!-- Зимнее звёздное небо: тонкий серп месяца, Вифлеемская звезда и снежные искры -->
    <path d="M324,20 A9.5,9.5 0 1,0 335,33 A7.5,7.5 0 1,1 324,20 Z" fill="#f2f8ff" opacity="0.95" />
    <g transform="translate(274, 24)" fill="#f4f9ff">
      <path d="M0,-8.5 L1.4,-2 L8,0 L1.4,2 L0,8.5 L-1.4,2 L-8,0 L-1.4,-2 Z" opacity="0.95" />
      <path d="M-4.4,-4.4 L0,-1.4 L4.4,-4.4 L1.4,0 L4.4,4.4 L0,1.4 L-4.4,4.4 L-1.4,0 Z" fill="#ffe694" opacity="0.72" />
    </g>
    <g fill="#d9ecff" opacity="0.72">
      <path d="M242,20 L243,22.4 L245.5,23.2 L243,24 L242,26.5 L241,24 L238.5,23.2 L241,22.4 Z" />
      <path d="M298,32 L298.8,33.8 L300.6,34.6 L298.8,35.4 L298,37.2 L297.2,35.4 L295.4,34.6 L297.2,33.8 Z" />
      <circle cx="256" cy="39" r="1.15" /><circle cx="218" cy="24" r="1" />
      <circle cx="290" cy="46" r="1.1" /><circle cx="342" cy="52" r="1.2" />
      <circle cx="192" cy="30" r="0.9" /><circle cx="264" cy="54" r="1" />
    </g>

    <!-- Дальний снежный холм и ели -->
    <path d="M196,158 Q256,126 312,130 Q340,132 364,142 L364,218 L170,218 Z" fill="url(#gz-drift-1)" />
    <g fill="#2e68d6" opacity="0.82">
      <path d="M236,144 L230,144 L234,137 L231,137 L236,129 L241,137 L238,137 L242,144 Z" />
      <path d="M248,140 L243,140 L246,134 L244,134 L248,127 L252,134 L250,134 L253,140 Z" />
      <path d="M350,144 L344,144 L348,136 L345,136 L350,127 L355,136 L352,136 L356,144 Z" />
    </g>

    <!-- БЕЛОКАМЕННЫЙ РУССКИЙ ХРАМ (справа, аккуратно не задевает текст) -->
    <g transform="translate(302, 46) scale(0.92)">
      <!-- Тёплый ореол от окон храма -->
      <ellipse cx="29" cy="76" rx="22" ry="11" fill="url(#gz-win-glow)" />
      <rect x="6" y="64" width="46" height="44" fill="#f0f7ff" stroke="#143a8a" stroke-width="1.25" />
      <path d="M21,64 V108 M37,64 V108" stroke="#143a8a" stroke-width="1" />
      <path d="M6,65 Q13.5,55 21,65 Q29,54 37,65 Q44.5,55 52,65 Z" fill="#f0f7ff" stroke="#143a8a" stroke-width="1.2" />
      <path d="M9,64 Q13.5,58 18,64 M24,64 Q29,57 34,64 M40,64 Q44.5,58 49,64" fill="none" stroke="#3c72d8" stroke-width="0.9" />
      <path d="M6,84 H52" stroke="#143a8a" stroke-width="0.9" />
      <path d="M6,88 Q9.8,84.5 13.6,88 Q17.4,84.5 21.2,88 Q25,84.5 29,88 Q33,84.5 36.8,88 Q40.6,84.5 44.4,88 Q48.2,84.5 52,88" fill="none" stroke="#143a8a" stroke-width="0.85" />
      <!-- Светящиеся тёплые окна -->
      <path d="M26.5,79 V71 A2.5,2.5 0 0,1 31.5,71 V79 Z" fill="#ffd966" stroke="#143a8a" stroke-width="0.85" />
      <path d="M11.5,79 V72 A2,2 0 0,1 15.5,72 V79 Z" fill="#ffd966" stroke="#143a8a" stroke-width="0.8" />
      <path d="M42.5,79 V72 A2,2 0 0,1 46.5,72 V79 Z" fill="#ffd966" stroke="#143a8a" stroke-width="0.8" />
      <path d="M25,108 V95 A4,4 0 0,1 33,95 V108 Z" fill="#143a8a" />
      <path d="M23.5,108 V94.5 A5.5,5.5 0 0,1 34.5,94.5 V108" fill="none" stroke="#3c72d8" stroke-width="0.85" />

      <!-- Кокошники -->
      <path d="M18,57 Q23.5,48 29,57 Q34.5,48 40,57 Z" fill="#d9ecff" stroke="#143a8a" stroke-width="1.05" />
      <path d="M22,52 Q29,43 36,52 Z" fill="#f0f7ff" stroke="#143a8a" stroke-width="1.05" />

      <!-- Боковые главки -->
      <rect x="8.5" y="42" width="10" height="20" fill="#f0f7ff" stroke="#143a8a" stroke-width="1.05" />
      <path d="M12,56 V48 A1.5,1.5 0 0,1 15,48 V56 Z" fill="#143a8a" />
      <path d="M13.5,26 C8.5,32 6.8,37.5 8.5,42 L18.5,42 C20.2,37.5 18.5,32 13.5,26 Z" fill="#b8daff" stroke="#143a8a" stroke-width="1.1" />
      <path d="M9.5,38 L16.5,32 M17.5,38 L10.5,32" stroke="#143a8a" stroke-width="0.7" opacity="0.65" />
      <path d="M13.5,18 V26 M11.2,21 H15.8 M12,24 L15,23" stroke="#f5d982" stroke-width="1.1" stroke-linecap="round" />

      <rect x="39.5" y="42" width="10" height="20" fill="#f0f7ff" stroke="#143a8a" stroke-width="1.05" />
      <path d="M43,56 V48 A1.5,1.5 0 0,1 46,48 V56 Z" fill="#143a8a" />
      <path d="M44.5,26 C39.5,32 37.8,37.5 39.5,42 L49.5,42 C51.2,37.5 49.5,32 44.5,26 Z" fill="#b8daff" stroke="#143a8a" stroke-width="1.1" />
      <path d="M40.5,38 L47.5,32 M48.5,38 L41.5,32" stroke="#143a8a" stroke-width="0.7" opacity="0.65" />
      <path d="M44.5,18 V26 M42.2,21 H46.8 M43,24 L46,23" stroke="#f5d982" stroke-width="1.1" stroke-linecap="round" />

      <!-- Главный барабан и чешуйчатая луковка -->
      <rect x="21.5" y="30" width="15" height="25" fill="#f0f7ff" stroke="#143a8a" stroke-width="1.15" />
      <path d="M21.5,33 H36.5" stroke="#3c72d8" stroke-width="0.85" />
      <path d="M24.2,48 V38 A1.4,1.4 0 0,1 27,38 V48 Z M31,48 V38 A1.4,1.4 0 0,1 33.8,38 V48 Z" fill="#143a8a" />
      <path d="M29,9 C21.5,16.5 19,24 21.5,30 L36.5,30 C39,24 36.5,16.5 29,9 Z" fill="#f2f8ff" stroke="#143a8a" stroke-width="1.2" />
      <g stroke="#295ec4" stroke-width="0.78" opacity="0.82">
        <path d="M22,26 L33,15 M25,29 L36,19 M21,21 L29,13" />
        <path d="M36,26 L25,15 M33,29 L22,19 M37,21 L29,13" />
      </g>
      <!-- Позолоченный восьмиконечный крест -->
      <path d="M29,0 V9.5 M27,2.4 H31 M25.5,4.6 H32.5 M27,7.4 L31,6.2" stroke="#f8df8c" stroke-width="1.25" stroke-linecap="round" />
    </g>

    <!-- Средний сугроб -->
    <path d="M0,180 Q82,162 174,172 Q242,178 294,148 Q328,130 364,142 L364,218 L0,218 Z" fill="url(#gz-drift-2)" />
    <path d="M204,166 Q254,148 302,148 Q334,148 364,140" fill="none" stroke="#a6d0ff" stroke-width="1.15" opacity="0.52" />

    <!-- РЕЗНАЯ ИЗБА-ТЕРЕМ (сдвинута правее и чуть компактнее — полный простор для «0 дней подряд») -->
    <g transform="translate(260, 114) scale(0.76)">
      <ellipse cx="34" cy="39" rx="22" ry="12" fill="url(#gz-win-glow)" />
      <!-- Кудрявый дымок -->
      <path d="M47,-2 C49,-10 56,-12 56,-18 C56,-23 51,-26 48,-23 C46,-21 48,-18 51,-18" fill="none" stroke="#d9ecff" stroke-width="1.5" stroke-linecap="round" opacity="0.78" />
      <circle cx="58" cy="-26" r="1.35" fill="#d9ecff" opacity="0.55" />
      <rect x="44" y="0" width="7" height="14" fill="#cfe5ff" stroke="#143a8a" stroke-width="1.1" />
      <path d="M42.5,0 Q47.5,-3 52.5,0 Z" fill="#ffffff" stroke="#143a8a" stroke-width="0.9" />

      <!-- Сруб -->
      <rect x="11" y="25" width="46" height="31" fill="#174196" stroke="#d9ecff" stroke-width="1.3" />
      <g stroke="#8ec2ff" stroke-width="0.85" opacity="0.55">
        <path d="M11,30 H57 M11,35 H57 M11,40 H57 M11,45 H57 M11,50 H57" />
      </g>
      <g fill="#cfe5ff" stroke="#143a8a" stroke-width="0.85">
        <circle cx="9.5" cy="28" r="2.2" /><circle cx="9.5" cy="33" r="2.2" /><circle cx="9.5" cy="38" r="2.2" /><circle cx="9.5" cy="43" r="2.2" /><circle cx="9.5" cy="48" r="2.2" />
        <circle cx="58.5" cy="28" r="2.2" /><circle cx="58.5" cy="33" r="2.2" /><circle cx="58.5" cy="38" r="2.2" /><circle cx="58.5" cy="43" r="2.2" /><circle cx="58.5" cy="48" r="2.2" />
      </g>

      <!-- Крыша со снегом и резным коньком -->
      <path d="M10,26 L34,6 L58,26 Z" fill="#1c4cad" stroke="#d9ecff" stroke-width="1.2" />
      <path d="M30.5,22 V16.5 A3.5,3.5 0 0,1 37.5,16.5 V22 Z" fill="#ffd966" stroke="#edf6ff" stroke-width="1" />
      <path d="M34,13 V22 M30.5,18 H37.5" stroke="#143a8a" stroke-width="0.85" />
      <path d="M2,28 L34,1 L66,28 C62,30 58,28 55,25 L34,7 L13,25 C10,28 6,30 2,28 Z" fill="#f4f9ff" stroke="#143a8a" stroke-width="1.25" />
      <path d="M34,1 L31,-4 C33,-5.5 36,-4.5 35.5,-2 L37.5,-3 L34,1 Z" fill="#f4f9ff" stroke="#143a8a" stroke-width="0.9" />
      <path d="M12,26 Q15,29 18,26 Q21,29 24,26 Q27,29 30,26 M38,26 Q41,29 44,26 Q47,29 50,26 Q53,29 56,26" fill="none" stroke="#e6f2ff" stroke-width="1.15" />
      <path d="M34,7 V12.5" stroke="#e6f2ff" stroke-width="1.6" stroke-linecap="round" />

      {#each [17, 41] as wx (wx)}
        <path d="M{wx - 2},32 Q{wx + 5},27.5 {wx + 12},32 L{wx + 12},46 L{wx - 2},46 Z" fill="#e8f3ff" stroke="#143a8a" stroke-width="0.95" />
        <rect x={wx} y="33.5" width="10" height="10.5" rx="0.8" fill="#ffd966" stroke="#143a8a" stroke-width="0.85" />
        <path d="M{wx + 5},33.5 V44 M{wx},38.5 H{wx + 10}" stroke="#143a8a" stroke-width="0.95" />
        <path d="M{wx - 3},46 H{wx + 13}" stroke="#e8f3ff" stroke-width="1.5" stroke-linecap="round" />
      {/each}
    </g>

    <!-- Ели в снегу -->
    <g transform="translate(314, 126) scale(0.88)">
      <path d="M0,0 L-6,10 L-2,10 L-9,21 L-4,21 L-12,33 L12,33 L4,21 L9,21 L2,10 L6,10 Z" fill="#153c8e" stroke="#d9ecff" stroke-width="1" />
      <path d="M0,0 L-5.5,9 Q0,11 5.5,9 Z M-8,20 Q0,23 8,20 L4,14 L-4,14 Z M-11,31 Q0,34 11,31 L7,25 L-7,25 Z" fill="#eff7ff" />
    </g>
    <g transform="translate(248, 136) scale(0.64)">
      <path d="M0,0 L-6,10 L-2,10 L-9,21 L-4,21 L-12,33 L12,33 L4,21 L9,21 L2,10 L6,10 Z" fill="#153c8e" stroke="#d9ecff" stroke-width="1.1" />
      <path d="M0,0 L-5.5,9 Q0,11 5.5,9 Z M-8,20 Q0,23 8,20 L4,14 L-4,14 Z M-11,31 Q0,34 11,31 L7,25 L-7,25 Z" fill="#eff7ff" />
    </g>

    <!-- Передний мягкий сугроб -->
    <path d="M0,188 Q90,168 184,182 Q274,196 364,170 L364,218 L0,218 Z" fill="#f0f7ff" opacity="0.14" />
    <path d="M18,204 Q96,192 186,202 Q276,210 344,194" fill="none" stroke="#a6d0ff" stroke-width="1" stroke-opacity="0.48" />
  </svg>
{:else}
  <!-- ХОХЛОМА: МУЗЕЙНАЯ РОСПИСЬ ПО ЧЁРНОМУ ЛАКУ С СУСАЛЬНЫМ ЗОЛОТОМ -->
  <svg class="hero-svg khokhloma" viewBox="0 0 360 216" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="kh-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fde494" />
        <stop offset="52%" stop-color="#e8b338" />
        <stop offset="100%" stop-color="#b67914" />
      </linearGradient>
      <linearGradient id="kh-red" x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="#ec3d29" />
        <stop offset="100%" stop-color="#b81e16" />
      </linearGradient>
      <radialGradient id="kh-warm-glow" cx="85%" cy="46%" r="44%">
        <stop offset="0%" stop-color="#e8a832" stop-opacity="0.22" />
        <stop offset="55%" stop-color="#c4261c" stop-opacity="0.09" />
        <stop offset="100%" stop-color="#0b0704" stop-opacity="0" />
      </radialGradient>
    </defs>

    <!-- Тёплое лаковое свечение за цветочной веткой -->
    <rect width="360" height="216" fill="url(#kh-warm-glow)" />

    <!-- Ажурные золотые уголки внутри двойной рамки (все 4 угла) -->
    <g fill="none" stroke="url(#kh-gold)" stroke-width="1.45" stroke-linecap="round">
      <path d="M16,44 C16,22 22,16 44,16" />
      <path d="M21,34 C21,23 23,21 34,21" stroke="#68a63c" stroke-width="1.15" />
      <path d="M16,172 C16,194 22,200 44,200" />
      <path d="M21,182 C21,193 23,195 34,195" stroke="#68a63c" stroke-width="1.15" />
      <path d="M344,44 C344,22 338,16 316,16" />
      <path d="M344,172 C344,194 338,200 316,200" />
    </g>
    <g fill="url(#kh-red)">
      <circle cx="24" cy="24" r="2.6" /><circle cx="24" cy="192" r="2.6" />
      <circle cx="336" cy="24" r="2.6" /><circle cx="336" cy="192" r="2.6" />
    </g>
    <g fill="#fce391">
      <circle cx="24" cy="24" r="0.95" /><circle cx="24" cy="192" r="0.95" />
      <circle cx="336" cy="24" r="0.95" /><circle cx="336" cy="192" r="0.95" />
    </g>

    <!-- Правая парадная ветка хохломы (единый стиль Семёновской росписи: 8-лепестковый жар-цветок, трилистники, рябина и земляничка на цельной золотой лозе) -->
    <g transform="translate(264, 14) scale(0.9)">
      <!-- Главная плавная золотая лоза и ответвления -->
      <path d="M84,186 C80,140 68,104 54,66 C48,48 52,34 62,28" fill="none" stroke="url(#kh-gold)" stroke-width="2.4" stroke-linecap="round" />
      <!-- Ветка налево к земляничке (плавно соединена с главной лозой и оканчивается ровно в чашечке ягоды!) -->
      <path d="M58,78 C40,66 26,72 24,88" fill="none" stroke="url(#kh-gold)" stroke-width="1.8" stroke-linecap="round" />
      <!-- Нижняя изящная ветка вдоль рамки -->
      <path d="M74,148 C46,154 22,164 2,174" fill="none" stroke="url(#kh-gold)" stroke-width="1.65" stroke-linecap="round" />
      <!-- Плавные золотые завитки-кудрины -->
      <path d="M54,66 C34,54 30,34 40,22 C48,14 58,20 53,29 C49,35 42,33 44,27" fill="none" stroke="url(#kh-gold)" stroke-width="1.55" stroke-linecap="round" />
      <path d="M80,162 C94,154 98,140 90,132 C84,126 76,132 80,138" fill="none" stroke="url(#kh-gold)" stroke-width="1.5" stroke-linecap="round" />

      <!-- Воздушные осочки «травки» (гладкие дуги без тяжёлых клиньев) -->
      <path d="M74,126 C88,104 94,80 90,58 C88,80 80,104 68,124 Z" fill="url(#kh-gold)" opacity="0.88" />
      <path d="M76,144 C90,130 96,112 94,94 C90,112 82,128 70,140 Z" fill="#68a63c" opacity="0.92" />
      <path d="M36,156 C22,148 8,148 -4,155 C10,152 22,154 33,162 Z" fill="#68a63c" opacity="0.88" />
      <path d="M46,72 C36,64 24,62 12,66 C24,66 34,69 44,77 Z" fill="#68a63c" opacity="0.88" />

      <!-- Плавные классические трилистники с тонкой чёрной разживкой -->
      <g transform="translate(64, 80) rotate(32) scale(0.95)">
        <path d="M0,0 C-7,-5.5 -8.5,-16 0,-27 C8.5,-16 7,-5.5 0,0 Z" fill="#68a63c" />
        <path d="M0,0 C7,-5.5 8.5,-16 0,-27 Z" fill="url(#kh-gold)" />
        <path d="M0,-2 L0,-22 M0,-9.5 L-4,-14.5 M0,-9.5 L4,-14.5 M0,-16 L-2.8,-19.5 M0,-16 L2.8,-19.5" stroke="#0c0907" stroke-width="1" stroke-linecap="round" fill="none" />
        <g transform="translate(-1,-1.5) rotate(-40) scale(0.72)">
          <path d="M0,0 C-7,-5.5 -8.5,-16 0,-27 C8.5,-16 7,-5.5 0,0 Z" fill="url(#kh-gold)" />
          <path d="M0,-2 L0,-21 M0,-9.5 L-3.6,-14 M0,-9.5 L3.6,-14" stroke="#0c0907" stroke-width="1.15" stroke-linecap="round" fill="none" />
        </g>
        <g transform="translate(1,-1.5) rotate(40) scale(0.72)">
          <path d="M0,0 C-7,-5.5 -8.5,-16 0,-27 C8.5,-16 7,-5.5 0,0 Z" fill="#68a63c" />
          <path d="M0,-2 L0,-21 M0,-9.5 L-3.6,-14 M0,-9.5 L3.6,-14" stroke="#0c0907" stroke-width="1.15" stroke-linecap="round" fill="none" />
        </g>
      </g>
      <g transform="translate(46, 148) rotate(-44) scale(0.88)">
        <path d="M0,0 C-7,-5.5 -8.5,-16 0,-27 C8.5,-16 7,-5.5 0,0 Z" fill="#68a63c" />
        <path d="M0,0 C7,-5.5 8.5,-16 0,-27 Z" fill="url(#kh-gold)" />
        <path d="M0,-2 L0,-22 M0,-9.5 L-4,-14.5 M0,-9.5 L4,-14.5" stroke="#0c0907" stroke-width="1" stroke-linecap="round" fill="none" />
        <g transform="translate(-1,-1.5) rotate(-40) scale(0.72)">
          <path d="M0,0 C-7,-5.5 -8.5,-16 0,-27 C8.5,-16 7,-5.5 0,0 Z" fill="url(#kh-gold)" />
          <path d="M0,-2 L0,-21 M0,-9.5 L-3.6,-14 M0,-9.5 L3.6,-14" stroke="#0c0907" stroke-width="1.15" stroke-linecap="round" fill="none" />
        </g>
        <g transform="translate(1,-1.5) rotate(40) scale(0.72)">
          <path d="M0,0 C-7,-5.5 -8.5,-16 0,-27 C8.5,-16 7,-5.5 0,0 Z" fill="#68a63c" />
          <path d="M0,-2 L0,-21 M0,-9.5 L-3.6,-14 M0,-9.5 L3.6,-14" stroke="#0c0907" stroke-width="1.15" stroke-linecap="round" fill="none" />
        </g>
      </g>

      <!-- Симметричный 8-лепестковый жар-цветок Семёновской росписи -->
      <g transform="translate(68, 30) scale(0.82)">
        {#each [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5] as a (a)}
          <path d="M0,-11 C-2.2,-16 -2.2,-22.5 0,-26 C2.2,-22.5 2.2,-16 0,-11 Z" fill="#fde494" opacity="0.72" transform="rotate({a})" />
        {/each}
        {#each [0, 45, 90, 135, 180, 225, 270, 315] as a (a)}
          <path d="M0,-7.5 C-7,-14 -8,-25.5 0,-32.5 C8,-25.5 7,-14 0,-7.5 Z" fill="url(#kh-gold)" transform="rotate({a})" />
          <path d="M0,-8 C-4.7,-13.5 -5.2,-22 0,-27.2 C5.2,-22 4.7,-13.5 0,-8 Z" fill="url(#kh-red)" transform="rotate({a})" />
          <path d="M0,-10 L0,-22.5" stroke="#0c0907" stroke-width="1.05" stroke-linecap="round" fill="none" transform="rotate({a})" />
        {/each}
        <circle cx="0" cy="0" r="7.4" fill="#0c0907" />
        <circle cx="0" cy="0" r="5" fill="#fde494" />
        <circle cx="0" cy="0" r="2.2" fill="#d92b1e" />
      </g>

      <!-- Хохломская земляничка (висит прямо на золотом стебле в точке 24,88) -->
      <g transform="translate(24, 88) rotate(-8) scale(0.9)">
        <path d="M0,1 C8.2,1 11,9.5 7.6,18.5 C5,24.8 2,27.5 0,28.5 C-2,27.5 -5,24.8 -7.6,18.5 C-11,9.5 -8.2,1 0,1 Z" fill="url(#kh-red)" />
        <path d="M-6,5.2 C-8,11.5 -6.4,18.2 -2,24" fill="none" stroke="#fde494" stroke-width="1.4" stroke-linecap="round" />
        <g fill="#fde494">
          <circle cx="-3.4" cy="9" r="1" /><circle cx="1.2" cy="8.4" r="1" /><circle cx="5" cy="10.2" r="1" />
          <circle cx="-4" cy="14.6" r="1" /><circle cx="0.2" cy="14" r="1" /><circle cx="4.2" cy="15.5" r="1" />
          <circle cx="-2.1" cy="20" r="0.95" /><circle cx="2.1" cy="20" r="0.95" />
          <circle cx="0" cy="24" r="0.9" />
        </g>
        <path d="M0,0 C-3.4,-2 -8,-1 -9,3.2 C-5.8,1.8 -2.8,2.8 0,4.6 C2.8,2.8 5.8,1.8 9,3.2 C8,-1 3.4,-2 0,0 Z" fill="#68a63c" stroke="#0c0907" stroke-width="0.8" stroke-linejoin="round" />
      </g>

      <!-- Аккуратная 9-ягодная гроздь киноварной рябины -->
      <g transform="translate(66, 122) scale(0.9)">
        {#each [[-11, -11, 5.4], [0, -14, 5.6], [11, -10, 5.4], [-15, 0, 5.2], [-4, -2, 5.7], [8, -1, 5.6], [16, 2, 5.1], [-9, 10, 5.2], [3, 11, 5.4]] as [bx, by, br], i (i)}
          <circle cx={bx} cy={by} r={br} fill="url(#kh-red)" />
          <path d="M{bx! - br! * 0.5},{by! + br! * 0.18} A{br! * 0.62},{br! * 0.62} 0 0,0 {bx! - br! * 0.04},{by! + br! * 0.6}" stroke="#fde494" stroke-width="1.25" stroke-linecap="round" fill="none" />
          <circle cx={bx! + br! * 0.2} cy={by! - br! * 0.24} r="1.05" fill="#0c0907" />
        {/each}
      </g>

      <!-- Деликатная приписка бусинами вдоль завитков -->
      <g fill="#d92b1e">
        <circle cx="26" cy="48" r="2.2" />
        <circle cx="18" cy="158" r="2.3" /><circle cx="8" cy="164" r="1.9" />
      </g>
      <g fill="#fde494">
        <circle cx="32" cy="40" r="1.4" /><circle cx="24" cy="166" r="1.4" /><circle cx="-2" cy="170" r="1.3" />
      </g>
    </g>
  </svg>
{/if}

<style>
  .hero-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    display: block;
  }
</style>
