<script module lang="ts">
  export interface Passage { id: number; start: number; end: number; width: number; height: number }
</script>

<script lang="ts">
  let { trail }: { trail: Passage } = $props();
  const shoulder = $derived(Math.min(trail.height * .47, trail.height - 4));
  const corner = $derived(Math.min(4, Math.abs(trail.start - trail.end) / 2));
  const direction = $derived(Math.sign(trail.end - trail.start));
  const route = $derived(corner < 1 ? `M${trail.start} 1 L${trail.end} ${trail.height - 1}` :
    `M${trail.start} 1 V${shoulder - corner} Q${trail.start} ${shoulder} ${trail.start + corner * direction} ${shoulder} H${trail.end - corner * direction} Q${trail.end} ${shoulder} ${trail.end} ${shoulder + corner} V${trail.height - 1}`);
</script>

<svg class="atlas-passage" aria-hidden="true" focusable="false"
  viewBox={`0 0 ${trail.width} ${trail.height}`}
  style:height={`${trail.height}px`} style:top={`${-trail.height}px`}>
  <path d={route} pathLength="1" />
  <circle cx={trail.end} cy={trail.height - 1} r="1.85" />
</svg>

<style>
  .atlas-passage {
    position: absolute;
    inset-inline: 0;
    width: 100%;
    overflow: visible;
    color: var(--accent);
    pointer-events: none;
    animation: route-fade 510ms ease-out both;
  }
  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.65;
    stroke-linecap: round;
    stroke-dasharray: 1;
    animation: route-ink 300ms cubic-bezier(.32,.68,.26,1) both;
  }
  circle { fill: currentColor; animation: route-dot 170ms ease-out 220ms both; }
  @keyframes route-fade {
    0%, 62% { opacity: .78; }
    100% { opacity: 0; }
  }
  @keyframes route-ink { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
  @keyframes route-dot { from { opacity: 0; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .atlas-passage { display: none; } }
  :global([data-motion='reduced']) .atlas-passage { display: none; }
</style>
