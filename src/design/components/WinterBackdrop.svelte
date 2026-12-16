<script lang="ts">
  import { activeWinter, motionOK } from '$lib/core/settings.svelte';
  import { GZHEL_ORNAMENT, KHOKHLOMA_ORNAMENT } from '$lib/design/winter/patterns';

  interface Flake {
    x: number;
    size: number;
    dur: number;
    delay: number;
    dx: number;
    op: number;
    star?: boolean;
  }

  const FLAKES: Flake[] = [
    { x: 5, size: 13, dur: 19, delay: -3, dx: 18, op: 0.36 },
    { x: 14, size: 8, dur: 26, delay: -11, dx: -14, op: 0.26, star: true },
    { x: 24, size: 15, dur: 17, delay: -6, dx: 20, op: 0.34 },
    { x: 35, size: 9, dur: 24, delay: -16, dx: -16, op: 0.24, star: true },
    { x: 46, size: 12, dur: 21, delay: -2, dx: 14, op: 0.28 },
    { x: 57, size: 10, dur: 25, delay: -19, dx: -15, op: 0.22, star: true },
    { x: 68, size: 14, dur: 18, delay: -8, dx: 17, op: 0.34 },
    { x: 78, size: 9, dur: 27, delay: -14, dx: -18, op: 0.26, star: true },
    { x: 87, size: 15, dur: 16, delay: -4, dx: 15, op: 0.38 },
    { x: 94, size: 10, dur: 22, delay: -12, dx: -14, op: 0.3, star: true },
  ];

  const winter = $derived(activeWinter());
</script>

{#if winter !== 'off'}
  <div class="aura {winter}" aria-hidden="true"></div>
  <div class="ornament-field" aria-hidden="true">
    <img
      class="ornament {winter}"
      src={winter === 'khokhloma' ? KHOKHLOMA_ORNAMENT : GZHEL_ORNAMENT}
      alt=""
      decoding="async"
    />
  </div>

  {#if motionOK()}
    <div class="snow {winter}" aria-hidden="true">
      {#each FLAKES as f, i (i)}
        <svg
          class="flake"
          class:star={f.star}
          viewBox="0 0 24 24"
          style:--x="{f.x}%"
          style:--sz="{f.size}px"
          style:--dur="{f.dur}s"
          style:--delay="{f.delay}s"
          style:--dx="{f.dx}px"
          style:--op={f.op}
        >
          {#if f.star}
            <!-- Восьмилучевая рождественская / золотая звёздочка -->
            <path
              d="M12 2 L13.8 9.2 L21 12 L13.8 14.8 L12 22 L10.2 14.8 L3 12 L10.2 9.2 Z"
              fill="currentColor"
            />
          {:else}
            <!-- Резная шестилучевая снежинка -->
            <g stroke="currentColor" stroke-width="1.45" stroke-linecap="round" fill="none">
              <path d="M12 2 V22 M3.34 7 L20.66 17 M20.66 7 L3.34 17" />
              <path d="M10 5 L12 7 L14 5 M10 19 L12 17 L14 19" />
              <path d="M6.2 6.8 L7.5 9.2 L5.1 10.2 M17.8 17.2 L16.5 14.8 L18.9 13.8" />
              <path d="M17.8 6.8 L16.5 9.2 L18.9 10.2 M6.2 17.2 L7.5 14.8 L5.1 13.8" />
            </g>
            <circle cx="12" cy="12" r="1.6" fill="currentColor" />
          {/if}
        </svg>
      {/each}
    </div>
  {/if}
{/if}

<style>
  .ornament-field {
    position: fixed;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    z-index: 0;
  }
  .ornament {
    position: absolute;
    top: calc(var(--safe-top) + 60px);
    right: 7px;
    width: clamp(126px, 36vw, 232px);
    max-width: none;
    opacity: 0.10;
    transform: rotate(8deg);
  }
  .ornament.gzhel { transform: scaleX(-1) rotate(-8deg); }
  :global([data-theme='dark']) .ornament.gzhel { filter: brightness(1.55) saturate(0.82); }
  :global([data-theme='light']) .ornament.khokhloma { filter: brightness(0.84) saturate(1.12); }
  /* Один живописный фрагмент на заставке; за текстом он не повышает визуальный шум. */
  :global(#app:has(.setup .hero)) .ornament {
    top: calc(var(--safe-top) + 28px);
    opacity: 0.72;
  }

  .aura {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 0;
  }
  .aura.gzhel {
    background:
      radial-gradient(ellipse 90% 34% at 50% -6%, rgba(56, 118, 224, 0.13), transparent 70%),
      radial-gradient(circle at 92% 94%, rgba(184, 138, 42, 0.08), transparent 42%);
  }
  :global([data-theme='dark']) .aura.gzhel {
    background:
      radial-gradient(ellipse 95% 38% at 50% -8%, rgba(88, 152, 255, 0.2), transparent 72%),
      radial-gradient(circle at 10% 92%, rgba(44, 102, 212, 0.14), transparent 46%);
  }
  .aura.khokhloma {
    background:
      radial-gradient(ellipse 92% 34% at 50% -6%, rgba(212, 154, 42, 0.16), transparent 70%),
      radial-gradient(circle at 90% 94%, rgba(196, 38, 28, 0.08), transparent 44%);
  }
  :global([data-theme='dark']) .aura.khokhloma {
    background:
      radial-gradient(ellipse 95% 38% at 50% -8%, rgba(232, 174, 52, 0.16), transparent 70%),
      radial-gradient(circle at 88% 92%, rgba(208, 42, 28, 0.12), transparent 46%);
  }

  .snow {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 0;
    overflow: hidden;
  }
  .flake {
    position: absolute;
    top: -24px;
    left: var(--x);
    width: var(--sz);
    height: var(--sz);
    color: var(--winter-snow, var(--winter-orn-2));
    opacity: var(--op);
    will-change: transform;
    animation: winter-fall var(--dur) linear var(--delay) infinite;
  }
  .flake.star {
    color: var(--winter-orn-3, var(--gold));
  }
  @keyframes winter-fall {
    0% {
      transform: translate3d(0, -16px, 0) rotate(0deg);
    }
    25% {
      transform: translate3d(var(--dx), 26vh, 0) rotate(90deg);
    }
    50% {
      transform: translate3d(0, 54vh, 0) rotate(180deg);
    }
    75% {
      transform: translate3d(calc(var(--dx) * -0.7), 80vh, 0) rotate(270deg);
    }
    100% {
      transform: translate3d(0, 108vh, 0) rotate(360deg);
    }
  }
</style>
