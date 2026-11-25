// Runs the article's checklist against a fresh bake: `npm test`
import { runChecklist } from '../src/core/checks.js';
import { buildScene } from '../src/core/scene.js';
import { buildWorld } from '../src/core/world.js';

const scene = buildScene(7);
let failed = 0;
for (const snowSeed of [1, 2, 3]) {
  const world = buildWorld({ scene, snowSeed });
  console.log(`\nsnow seed ${snowSeed}  (bake: ground ${world.ms.ground.toFixed(0)} ms, caps ${world.ms.caps.toFixed(0)} ms, ice ${world.ms.ice.toFixed(0)} ms)`);
  for (const c of runChecklist(world)) {
    if (!c.ok) failed++;
    console.log(`  ${c.ok ? 'PASS' : 'FAIL'}  ${c.id.padEnd(12)} ${c.value}`);
  }
  const s = world.stats;
  console.log(
    `  stats: stage shares ${s.stageShare.map((v) => v.toFixed(1)).join(' / ')} %, stage 1 on open ground ${s.stage1OnOpen.toFixed(2)} %, under trees ${s.stage1UnderTrees.toFixed(2)} %`,
  );
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
