<script lang="ts">
  import gzhelVillage from '$lib/design/winter/gzhel-village.svg?url';

  interface Props {
    winter: 'gzhel' | 'khokhloma';
  }
  let { winter }: Props = $props();
</script>

{#if winter === 'gzhel'}
  <img class="hero-svg gzhel" src={gzhelVillage} alt="" decoding="async" aria-hidden="true" />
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
