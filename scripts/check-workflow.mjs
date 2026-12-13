#!/usr/bin/env node
// OPCT 워크플로우 JSON 검사기.
// OPCT 앱 안의 검사 코드(normalizeWorkflow, diagnoseWorkflow)를 그대로 불러 쓰고,
// 이 스킬의 규칙(공유 Model/Machine, 과한 복잡도)을 더해 검사한다.
//
// 사용:
//   node check-workflow.mjs --env               # 이 맥 스펙 + OPCT 연결 기기 + 에이전트·스킬 목록
//   <OPCT nodes --json> | node check-workflow.mjs --save-nodes   # 연결 기기 목록 저장 (사용자가 직접 실행)
//   node check-workflow.mjs <file.json>         # 검사
//   node check-workflow.mjs <file.json> --layout  # 검사 + 노드 좌표 자동 정리 후 파일에 저장
//
// 읽기만 한다. OPCT 서버나 설정 파일은 건드리지 않는다(--layout 은 넘겨준 JSON 파일만 고친다).
// 연결 기기 목록은 OPCT 대표 전용 API 라서 직접 부르지 않는다. 사용자가 OPCT 의 `nodes --json` 을
// 직접 실행해 --save-nodes 로 넘겨주면, 토큰·합류 명령은 버리고 기기 정보만 .cache 에 저장한다.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const APP_LIB = process.env.OPCT_APP_LIB
  || '/Applications/OPCT.app/Contents/Resources/app/lib/';
const CONFIG = path.join(os.homedir(), '.connect-ai-hq/data/studio-config.json');

const NODES_CACHE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.cache', 'opct-nodes.json');
const OPCT_NODE = '/Applications/OPCT.app/Contents/Resources/node/bin/node';
const OPCT_CLI = '/Applications/OPCT.app/Contents/Resources/app/bin/connect-ai-hq.mjs';
const SAVE_CMD = `${OPCT_NODE} ${OPCT_CLI} nodes --json | node ${path.join(path.dirname(fileURLToPath(import.meta.url)), 'check-workflow.mjs').replace(os.homedir(), '~')} --save-nodes`;

const args = process.argv.slice(2);
const wantEnv = args.includes('--env');

// 연결 기기 목록 저장: 필요한 칸만 골라 담는다 (token, join 명령은 절대 저장하지 않음).
if (args.includes('--save-nodes')) {
  const input = fs.readFileSync(0, 'utf8');
  let parsed;
  try { parsed = JSON.parse(input); } catch {
    console.error('❌ 입력이 JSON 이 아닙니다. OPCT 명령 끝에 --json 을 붙였는지 확인하세요.');
    process.exit(1);
  }
  const list = Array.isArray(parsed?.nodes) ? parsed.nodes : [];
  if (!list.length) { console.error('❌ 기기 목록이 비어 있습니다.'); process.exit(1); }
  const nodes = list.map((n) => ({
    id: String(n.id || ''),
    name: n.name || n.hostname || n.id,
    kind: n.kind || '',
    platform: n.platform || '',
    chip: n.chip || '',
    cpus: Number(n.cpus) || 0,
    totalRamGb: Number(n.totalRamGb) || 0,
    gpu: n.gpu || '',
    isStudio: Boolean(n.isStudio),
    isLaptop: Boolean(n.isLaptop),
    clis: Array.isArray(n.clis) ? n.clis : [],
    localModels: (Array.isArray(n.localModels) ? n.localModels : []).map((m) => ({ id: m.id || m.name || '', sizeGb: m.sizeGb || (m.size ? Math.round(m.size / 1e8) / 10 : undefined) })),
    eldoRunning: Boolean(n.eldo?.running),
    online: n.online !== false,
    maxJobs: Number(n.maxJobs) || Math.min(4, Math.max(2, Math.floor((Number(n.cpus) || 4) / 4))),
  })).filter((n) => n.id);
  fs.mkdirSync(path.dirname(NODES_CACHE), { recursive: true });
  fs.writeFileSync(NODES_CACHE, `${JSON.stringify({ savedAt: new Date().toISOString(), opctOffline: Boolean(parsed.offline), nodes }, null, 2)}\n`);
  console.log(`✅ 기기 ${nodes.length}대 저장${parsed.offline ? ' (OPCT 가 꺼져 있어 이 맥만 읽힘)' : ''}: ${nodes.map((n) => n.name).join(', ')}`);
  process.exit(0);
}

// 이 맥의 ELDO 프로필 (이름·색만 있는 파일. 쿠키·비밀번호는 없음). 다른 기기 것은 OPCT 가 보내주지 않아 알 수 없다.
const ELDO_PROFILES = path.join(os.homedir(), '.connect-ai', 'browser', 'profiles.json');
function loadEldoProfiles() {
  try {
    const p = JSON.parse(fs.readFileSync(ELDO_PROFILES, 'utf8'));
    return (p.profiles || []).map((x) => ({ id: x.id, name: x.name, isDefault: Boolean(x.isDefault) })).filter((x) => x.name);
  } catch {
    return null;
  }
}
// ELDO 노드 instructions 의 약속된 표기: ELDO 프로필 "이름"
const PROFILE_RE = /ELDO\s*프로필\s*["“'‘]([^"”'’]+)["”'’]/;

function loadNodes() {
  try {
    const c = JSON.parse(fs.readFileSync(NODES_CACHE, 'utf8'));
    const ageH = (Date.now() - Date.parse(c.savedAt)) / 36e5;
    return { ...c, ageH };
  } catch {
    return null;
  }
}
const describeNode = (n) => {
  const bits = [n.chip, n.cpus ? `${n.cpus}코어` : '', n.totalRamGb ? `${n.totalRamGb}GB` : '', n.gpu && !/apple/i.test(n.gpu) ? n.gpu : '', n.isStudio ? 'Studio' : ''].filter(Boolean);
  return bits.join(' · ');
};
const wantLayout = args.includes('--layout');
const file = args.find((a) => !a.startsWith('--'));

function loadAgents() {
  try {
    const c = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
    return (c.agents || []).map((a) => ({ id: a.id, name: a.name || a.id, enabled: a.enabled !== false, skills: Array.isArray(a.skills) ? a.skills : [] }));
  } catch {
    return [];
  }
}

// OPCT 와 같은 폴더를 같은 순서로 읽는다 (lib/studio.mjs scanInstalledSkills). 스킬 id = 폴더 이름.
const SKILL_ROOTS = [
  path.join(os.homedir(), '.gemini', 'config', 'skills'),
  path.join(os.homedir(), '.agents', 'skills'),
  path.join(os.homedir(), '.claude', 'skills'),
];
function loadSkills() {
  const byId = new Map();
  for (const root of SKILL_ROOTS) {
    let entries = [];
    try { entries = fs.readdirSync(root); } catch { continue; }
    for (const id of entries) {
      if (id.startsWith('.') || byId.has(id)) continue;
      const file = path.join(root, id, 'SKILL.md');
      let raw;
      try { raw = fs.readFileSync(file, 'utf8').slice(0, 4096); } catch { continue; }
      const m = raw.match(/^description:[ \t]*(.*)$/m);
      let desc = (m ? m[1] : '').trim();
      if (/^[>|][-+]?$/.test(desc)) {
        // YAML 여러 줄 값: 다음의 들여쓴 줄들을 이어 붙인다
        const after = raw.slice(raw.indexOf(m[0]) + m[0].length).split('\n').slice(1);
        const lines = [];
        for (const l of after) { if (/^\s+\S/.test(l)) lines.push(l.trim()); else if (l.trim()) break; }
        desc = lines.join(' ');
      }
      desc = desc.replace(/^["']|["']$/g, '');
      const homeRel = file.startsWith(os.homedir()) ? `~${file.slice(os.homedir().length)}` : file;
      byId.set(id, { id, desc, path: homeRel });
    }
  }
  return byId;
}

function sh(cmd, a) {
  try { return execFileSync(cmd, a, { encoding: 'utf8' }).trim(); } catch { return ''; }
}

if (wantEnv) {
  const memGb = Math.round(os.totalmem() / 1024 ** 3);
  const cpu = sh('sysctl', ['-n', 'machdep.cpu.brand_string']) || os.cpus()[0]?.model || '?';
  const pcores = sh('sysctl', ['-n', 'hw.perflevel0.physicalcpu']);
  const ecores = sh('sysctl', ['-n', 'hw.perflevel1.physicalcpu']);
  console.log('## 이 컴퓨터');
  console.log(`- CPU: ${cpu} (${os.cpus().length}코어${pcores ? `, 성능 ${pcores} + 효율 ${ecores || 0}` : ''})`);
  console.log(`- 메모리: ${memGb}GB`);
  const clis = ['claude', 'codex', 'gemini', 'ollama', 'opencode'].filter((c) => sh('/bin/zsh', ['-lc', `command -v ${c}`]));
  console.log(`- 설치된 AI CLI: ${clis.join(', ') || '(못 찾음)'}`);
  if (clis.includes('ollama')) {
    const list = sh('/bin/zsh', ['-lc', 'ollama list 2>/dev/null | tail -n +2 | awk \'{print $1" ("$3$4")"}\'']);
    if (list) console.log(`- Ollama 모델: ${list.split('\n').join(', ')}`);
  }
  console.log('\n## OPCT 연결 기기 (Machine 노드 machineId = 아래 id)');
  const nc = loadNodes();
  if (!nc) {
    console.log('- (아직 안 읽음) 사용자가 자기 터미널에서 아래 명령을 실행해야 읽힌다:');
    console.log(`  ${SAVE_CMD}`);
  } else {
    console.log(`- 저장 시각: ${nc.savedAt} (${nc.ageH < 1 ? '1시간 안' : `${Math.round(nc.ageH)}시간 전`})${nc.ageH > 24 ? ' ⚠️ 오래됨: 다시 읽기를 권함' : ''}${nc.opctOffline ? ' ⚠️ OPCT 가 꺼진 상태로 읽어 이 맥만 있음' : ''}`);
    for (const n of nc.nodes) {
      const models = n.localModels.length ? ` · 로컬 모델: ${n.localModels.map((m) => m.id).slice(0, 8).join(', ')}` : '';
      console.log(`- ${n.id} · ${n.name}${n.online ? '' : ' (오프라인)'} — ${describeNode(n)} · 동시 ${n.maxJobs}개 · CLI: ${n.clis.join(', ') || '없음'} · ELDO ${n.eldoRunning ? '켜짐' : '꺼짐'}${models}`);
    }
    console.log(`  다시 읽기: ${SAVE_CMD}`);
  }
  console.log('\n## 이 맥의 ELDO 프로필 (ELDO 노드 instructions 에 ELDO 프로필 "이름" 으로 적기)');
  const ep = loadEldoProfiles();
  if (!ep) console.log('- (못 읽음: ELDO 가 이 맥에 없거나 아직 실행 안 함)');
  else for (const p of ep) console.log(`- ${p.name}${p.isDefault ? ' (기본)' : ''}`);
  console.log('- 다른 기기의 프로필은 여기서 알 수 없다. 그 기기에 ELDO 일을 맡기려면 사용자에게 그 기기의 프로필 이름을 묻는다.');
  console.log('\n## OPCT 에이전트 (agentId)');
  const ag = loadAgents();
  if (!ag.length) console.log('- (studio-config.json 을 못 읽음: 기본 id 사용 developer, marketer, writer, accountant, analyst, motion, desktop-ops)');
  for (const a of ag) console.log(`- ${a.id} · ${a.name}${a.enabled ? '' : ' (꺼짐)'}${a.skills.length ? ` — 기본 스킬: ${a.skills.join(', ')}` : ''}`);
  const sk = loadSkills();
  console.log(`\n## 설치된 스킬 (Skill 노드 assetId = 아래 id, ${sk.size}개)`);
  for (const s of sk.values()) console.log(`- ${s.id} — ${s.desc.slice(0, 110)}${s.desc.length > 110 ? '…' : ''}`);
  if (!file) process.exit(0);
}

if (!file) {
  console.error('사용: node check-workflow.mjs <workflow.json> [--layout] | --env');
  process.exit(2);
}

const dag = await import(path.join(APP_LIB, 'workflow-dag.mjs'));
const chk = await import(path.join(APP_LIB, 'workflow-check.mjs'));

const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
const wrapped = raw.workflow && Array.isArray(raw.workflow.nodes);
const wfIn = wrapped ? raw.workflow : raw;

const errors = [];
const warns = [];
const tips = [];

if (wrapped && raw.format !== 'opct-workflow-v1') warns.push('format 값이 "opct-workflow-v1" 이 아닙니다.');
if (!raw.name) warns.push('워크플로우 name 이 없습니다 (가져오면 "Imported Workflow" 로 들어감).');

// 1) OPCT 자체 정규화: 실패하면 가져오기도 실패한다.
let wf;
try {
  wf = dag.normalizeWorkflow(wfIn);
} catch (e) {
  console.log(`❌ OPCT 가 이 JSON 을 거부합니다: ${e.message}`);
  process.exit(1);
}

// 정규화 때 잘리거나 바뀐 값 알리기
const inById = new Map((wfIn.nodes || []).map((n) => [n.id, n]));
for (const n of wf.nodes) {
  const src = inById.get(n.id);
  if (!src) { warns.push(`노드 id "${n.id}" 가 정규화 중 바뀌었습니다 (영문·숫자·_- 만, 36자 이내).`); continue; }
  if (src.type !== n.type) errors.push(`노드 ${n.id}: type "${src.type}" 은 없는 종류라 agent 로 바뀝니다.`);
  if (n.type === 'agent' && String(src.config?.prompt || '').length > 2000) warns.push(`${n.label}: prompt 가 2000자를 넘어 잘립니다.`);
  if (String(src.label || '').length > 48) warns.push(`${n.id}: label 이 48자를 넘어 잘립니다.`);
}
if ((wfIn.edges || []).length !== wf.edges.length) warns.push(`연결선 ${(wfIn.edges || []).length - wf.edges.length}개가 버려졌습니다 (없는 노드, 자기 자신, 중복).`);

// 2) OPCT 앱의 Check 기능과 같은 진단
const report = chk.diagnoseWorkflow({ workflow: wf, checkFs: false });
for (const is of report.issues || []) {
  // 실행 환경(설치·로그인·ELDO 실행 여부)에 따른 항목은 여기서 판단할 수 없으니 참고로만
  const runtime = /not_installed|not_running|offline|cooldown|not_authenticated|no_ready_cli|standalone_conflict|preflight/.test(is.code);
  const line = `[${is.code}] ${is.title}${is.detail ? ` — ${is.detail}` : ''}`;
  if (runtime) tips.push(`(실행 환경) ${line}`);
  else if (is.severity === 'error') errors.push(line);
  else if (is.severity === 'warn') warns.push(line);
  else tips.push(line);
}

// 3) 스킬 규칙
const byType = (t) => wf.nodes.filter((n) => n.type === t);
const agents = byType('agent');
const parentsOf = (id) => wf.edges.filter((e) => e.to === id).map((e) => e.from);
const childrenOf = (id) => wf.edges.filter((e) => e.from === id).map((e) => e.to);
const neighbors = (id) => [...parentsOf(id), ...childrenOf(id)];

// 3-1) 같은 설정의 Model / Machine 노드가 여러 개면 하나로 합치기
const groupDup = (type, keyFn, what) => {
  const groups = new Map();
  for (const n of byType(type)) {
    const k = keyFn(n.config || {});
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(n);
  }
  for (const [k, list] of groups) {
    if (list.length > 1) {
      errors.push(`같은 ${what}(${k}) 노드가 ${list.length}개입니다: ${list.map((n) => n.label).join(', ')}. 하나만 만들고 여러 에이전트에 연결하세요.`);
    }
  }
};
groupDup('model', (c) => [c.modelId || 'auto', c.subModel || '', c.effort || ''].filter(Boolean).join('/'), 'Model');
// Machine: 'auto' 는 "가져온 뒤 사용자가 고를 자리"로도 쓰이므로, 라벨이 다르면 다른 기기 자리로 본다.
groupDup('machine', (c) => (c.machineId && c.machineId !== 'auto') ? c.machineId : 'auto', 'Machine');
const autoMachines = byType('machine').filter((n) => (n.config?.machineId || 'auto') === 'auto');
if (autoMachines.length > 1 && new Set(autoMachines.map((n) => n.label.trim())).size === autoMachines.length) {
  // 라벨이 모두 다르면 기기별 자리표시로 인정: 위에서 넣은 오류를 경고로 바꾼다.
  const i = errors.findIndex((e) => e.startsWith('같은 Machine(auto)'));
  if (i >= 0) errors.splice(i, 1);
  warns.push(`Machine 노드 ${autoMachines.length}개가 모두 auto 입니다 (${autoMachines.map((n) => n.label).join(', ')}). 가져온 뒤 각 노드에서 실제 기기를 골라야 합니다.`);
}
const nodeCache = loadNodes();
const fleetById = new Map((nodeCache?.nodes || []).map((n) => [n.id, n]));
for (const n of byType('machine')) {
  const id = n.config?.machineId || 'auto';
  if (id === 'auto' || id === 'local') continue;
  const fn = fleetById.get(id);
  if (!nodeCache) warns.push(`${n.label}: machineId "${id}" 를 확인할 연결 기기 목록이 없습니다. 가져올 때 OPCT 에 연결돼 있지 않은 id 면 "Auto · Best Mac" 으로 바뀝니다.`);
  else if (!fn) errors.push(`${n.label}: machineId "${id}" 는 연결 기기 목록에 없습니다. 가져오면 "Auto · Best Mac" 으로 바뀝니다. --env 의 id 를 쓰세요.`);
  else if (!fn.online) warns.push(`${n.label}: ${fn.name} 이(가) 지금 오프라인입니다. 가져올 때와 실행할 때 켜져 있어야 합니다 (꺼져 있으면 가져올 때 Auto 로 바뀜).`);
}

// 3-2) 에이전트마다 Model·Machine 이 정확히 하나씩 붙었는지
for (const a of agents) {
  const nb = neighbors(a.id).map((id) => wf.nodes.find((n) => n.id === id)).filter(Boolean);
  const m = nb.filter((n) => n.type === 'model').length;
  const h = nb.filter((n) => n.type === 'machine').length;
  if (m > 1) warns.push(`${a.label}: Model 노드가 ${m}개 붙어 있습니다 (첫 번째만 쓰임).`);
  if (h > 1) warns.push(`${a.label}: Machine 노드가 ${h}개 붙어 있습니다 (첫 번째만 쓰임).`);
  if (a.config?.model && a.config.model !== 'auto' && m) tips.push(`${a.label}: 노드 안 model="${a.config.model}" 과 Model 노드가 둘 다 있습니다. 하나로 통일하면 헷갈리지 않습니다.`);
}

// 3-3) agentId 가 OPCT 에 실제로 있는지 (없으면 가져올 때 다른 직원으로 바뀜)
const known = loadAgents();
if (known.length) {
  const ids = new Set(known.map((a) => a.id));
  for (const a of agents) {
    if (!ids.has(a.config.agentId)) errors.push(`${a.label}: agentId "${a.config.agentId}" 가 OPCT 에 없습니다. 가능: ${[...ids].join(', ')}`);
  }
}

// 3-3b) Skill 노드: 설치돼 있는지, 직원 기본 스킬과 겹치지 않는지
const installedSkills = loadSkills();
const agentSkillMap = new Map(known.map((a) => [a.id, a.skills]));
for (const n of wf.nodes.filter((x) => x.type === 'asset' && x.config?.assetKind === 'skill')) {
  const sid = String(n.config?.assetId || '').trim();
  if (!sid) { errors.push(`${n.label}: Skill 노드에 assetId(스킬 id)가 없습니다.`); continue; }
  if (!installedSkills.has(sid)) errors.push(`${n.label}: 스킬 "${sid}" 가 이 맥에 설치돼 있지 않습니다. --env 목록의 id 를 쓰세요.`);
  if (!String(n.config?.content || '').trim()) warns.push(`${n.label}: content 가 비어 있습니다. 에이전트에게는 이 글만 전달되니 "어떤 스킬을, 어디에(SKILL.md 경로), 무엇에 쓸지"를 적으세요.`);
  const linkedAgents = neighbors(n.id).map((id) => wf.nodes.find((x) => x.id === id)).filter((x) => x?.type === 'agent');
  for (const a of linkedAgents) {
    if ((agentSkillMap.get(a.config.agentId) || []).includes(sid)) {
      warns.push(`${n.label}: "${sid}" 는 ${a.label}(${a.config.agentId}) 직원의 기본 스킬이라 Skill 노드가 필요 없습니다. 지워서 단순하게 하세요.`);
    }
  }
}

// 3-3c) 기기 능력: 붙인 모델이 그 기기에 있는지, 단계마다 기기 한도를 넘지 않는지
const machineOf = (a) => {
  const mn = neighbors(a.id).map((id) => wf.nodes.find((x) => x.id === id)).find((x) => x?.type === 'machine');
  return mn?.config?.machineId || a.config?.machineId || 'auto';
};
const modelOf = (a) => {
  const mn = neighbors(a.id).map((id) => wf.nodes.find((x) => x.id === id)).find((x) => x?.type === 'model');
  return mn?.config?.modelId || a.config?.model || 'auto';
};
if (nodeCache) {
  for (const a of agents) {
    const fn = fleetById.get(machineOf(a));
    const mid = modelOf(a);
    if (!fn || mid === 'auto') continue;
    if (!fn.clis.includes(mid)) errors.push(`${a.label}: 모델 "${mid}" 가 ${fn.name} 에 없습니다 (그 기기 CLI: ${fn.clis.join(', ') || '없음'}).`);
    const hasEldo = neighbors(a.id).some((id) => wf.nodes.find((x) => x.id === id)?.type === 'eldo');
    if (hasEldo && !fn.eldoRunning) tips.push(`${a.label}: ${fn.name} 의 ELDO 가 지금 꺼져 있습니다. 실행 전에 켜 두세요.`);
  }
}

// 3-3d) ELDO 프로필: 적힌 이름이 그 에이전트가 도는 기기에 있는지
// ELDO 는 없는 프로필이면 Main 으로 바꾸지 않고 CAB_NO_PROFILE 로 멈춘다.
const localProfiles = loadEldoProfiles();
for (const en of byType('eldo')) {
  const m = String(en.config?.instructions || '').match(PROFILE_RE);
  const linked = neighbors(en.id).map((id) => wf.nodes.find((x) => x.id === id)).filter((x) => x?.type === 'agent');
  if (!m) {
    tips.push(`${en.label}: 프로필을 적지 않아 기본(Main) 프로필로 열립니다. 다른 계정이면 instructions 에 ELDO 프로필 "이름" 을 적으세요.`);
    continue;
  }
  const name = m[1].trim();
  const machines = new Set(linked.map((a) => machineOf(a)));
  for (const mid of machines) {
    if (mid === 'local') {
      if (localProfiles && !localProfiles.some((p) => p.name.toLowerCase() === name.toLowerCase() || p.id.toLowerCase() === name.toLowerCase())) {
        errors.push(`${en.label}: ELDO 프로필 "${name}" 이 이 맥에 없습니다 (있는 것: ${localProfiles.map((p) => p.name).join(', ')}). 없으면 실행 중 CAB_NO_PROFILE 로 멈춥니다.`);
      }
    } else if (mid === 'auto') {
      warns.push(`${en.label}: 기기가 auto 라 어느 기기의 ELDO 로 열릴지 모릅니다. 프로필 "${name}" 이 없는 기기에 가면 멈춥니다. ELDO 쓰는 에이전트는 기기를 정해 두세요.`);
    } else if (/^(main|default)$/i.test(name)) {
      const fn = fleetById.get(mid);
      tips.push(`${en.label}: 기본 프로필(Main)은 ${fn?.name || mid} 의 ELDO 에도 있습니다(이름을 바꾸지 않았다면). 그 기기 ELDO 에서 이 사이트에 로그인돼 있어야 합니다.`);
    } else {
      const fn = fleetById.get(mid);
      warns.push(`${en.label}: ${fn?.name || mid} 의 ELDO 프로필은 여기서 확인할 수 없습니다. 그 기기에 "${name}" 프로필이 있고 로그인돼 있는지 사용자 확인이 필요합니다.`);
    }
  }
}

// 3-3e) OPCT Check 의 자동 수정은 dedicated 가 아닌 ELDO 노드가 2개 이상이면(parallel 노드가 없을 때) 하나로 합친다.
// 프로필이나 기기가 다른 ELDO 노드가 합쳐지면 엉뚱한 계정으로 열리므로 dedicated 로 둬야 한다.
{
  const wired = byType('eldo').filter((n) => n.config?.spaceMode !== 'dedicated' && neighbors(n.id).some((id) => wf.nodes.find((x) => x.id === id)?.type === 'agent'));
  if (wired.length >= 2 && !byType('parallel').length) {
    const key = (n) => {
      const prof = (String(n.config?.instructions || '').match(PROFILE_RE)?.[1] || 'Main').trim().toLowerCase();
      const machines = [...new Set(neighbors(n.id).map((id) => wf.nodes.find((x) => x.id === id)).filter((x) => x?.type === 'agent').map((a) => machineOf(a)))].sort().join(',');
      return `${prof}@${machines}`;
    };
    if (new Set(wired.map(key)).size > 1) {
      errors.push(`ELDO 노드 ${wired.map((n) => n.label).join(', ')} 는 프로필이나 기기가 다른데 spaceMode 가 dedicated 가 아닙니다. OPCT Check 의 자동 수정이 이들을 하나로 합쳐 엉뚱한 계정으로 열 수 있습니다. 각각 "dedicated" 로 바꾸세요.`);
    }
  }
}

// 3-4) 트리거
const triggers = byType('trigger');
if (!triggers.length) warns.push('Trigger(시작) 노드가 없습니다.');
if (triggers.length > 1) warns.push(`Trigger 가 ${triggers.length}개입니다. 정말 필요한지 확인하세요.`);

// 3-5) 복잡도
const attachTypes = new Set(['model', 'machine', 'eldo', 'comfyui', 'asset', 'folder', 'business', 'github', 'payment', 'http']);
const execTypes = new Set(['agent', 'human', 'remote', 'verify', 'privacy']);
const execCount = wf.nodes.filter((n) => execTypes.has(n.type)).length;
if (wf.nodes.length > 15) warns.push(`노드가 ${wf.nodes.length}개입니다. 합칠 수 있는 단계가 없는지 다시 보세요.`);
for (const a of agents) {
  if (!String(a.config?.prompt || '').trim()) errors.push(`${a.label}: 에이전트 prompt 가 비어 있습니다.`);
}
const prompts = agents.map((a) => String(a.config?.prompt || '').replace(/\s+/g, ' ').trim());
for (let i = 0; i < prompts.length; i += 1) {
  for (let j = i + 1; j < prompts.length; j += 1) {
    if (prompts[i] && prompts[i] === prompts[j]) {
      tips.push(`${agents[i].label} 와 ${agents[j].label} 의 prompt 가 똑같습니다. Voting(같은 일 여러 번)이 의도가 아니면 하나로 합치세요.`);
    }
  }
}
for (const n of wf.nodes) {
  if (attachTypes.has(n.type) && neighbors(n.id).length === 0) errors.push(`${n.label}: 아무 데도 연결되지 않은 ${n.type} 노드입니다. 지우거나 연결하세요.`);
}

// 4) 실행 단계 (직렬/병렬) 보기
const a2 = dag.analyzeDag(wf);
const level = new Map();
for (const n of a2.execNodes) {
  const ps = a2.execParents.get(n.id) || [];
  level.set(n.id, ps.length ? Math.max(...ps.map((p) => level.get(p) || 0)) + 1 : 1);
}
const stages = new Map();
for (const n of a2.execNodes) {
  const l = level.get(n.id);
  if (!stages.has(l)) stages.set(l, []);
  stages.get(l).push(n);
}
const attachLabel = (id) => {
  const nb = neighbors(id).map((x) => wf.nodes.find((n) => n.id === x)).filter((n) => n && attachTypes.has(n.type));
  return nb.length ? ` [${nb.map((n) => `${n.type}:${n.label}`).join(', ')}]` : '';
};
const maxWidth = Math.max(0, ...[...stages.values()].map((s) => s.length));
if (nodeCache) {
  for (const [l, list] of stages) {
    const per = new Map();
    for (const n of list.filter((x) => x.type === 'agent')) {
      const mid = machineOf(n);
      per.set(mid, (per.get(mid) || 0) + 1);
    }
    for (const [mid, cnt] of per) {
      const fn = fleetById.get(mid);
      if (fn && cnt > fn.maxJobs) warns.push(`${l}단계: ${fn.name} 에 에이전트 ${cnt}개가 동시에 몰립니다 (한도 ${fn.maxJobs}). 넘는 만큼은 줄 서서 기다립니다. 다른 기기로 나누거나 직렬로 바꾸세요.`);
    }
  }
}

// --layout: 좌표 정리 후 저장
if (wantLayout) {
  const laid = dag.autoLayoutWorkflow(wf);
  const out = wrapped ? { ...raw, workflow: laid } : laid;
  fs.writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
}

// 출력
console.log(`# 검사: ${raw.name || path.basename(file)}`);
console.log(`노드 ${wf.nodes.length}개 (실행 ${execCount} · 에이전트 ${agents.length} · Model ${byType('model').length} · Machine ${byType('machine').length}) · 연결선 ${wf.edges.length}개`);
console.log(`OPCT Check 점수: ${report.score} (${report.status})`);
console.log('\n## 실행 순서 (같은 단계 = 동시에 실행)');
for (const [l, list] of [...stages.entries()].sort((x, y) => x[0] - y[0])) {
  console.log(`${l}. ${list.map((n) => `${n.label}(${n.type})${attachLabel(n.id)}`).join('  ∥  ')}`);
}
console.log(`최대 동시 실행: ${maxWidth}개`);
const show = (title, arr, mark) => {
  if (!arr.length) return;
  console.log(`\n## ${title} (${arr.length})`);
  for (const s of arr) console.log(`${mark} ${s}`);
};
show('오류 — 고쳐야 함', errors, '❌');
show('경고', warns, '⚠️');
show('참고', tips, '💡');
console.log(errors.length ? '\n결과: 실패' : '\n결과: 통과');
if (wantLayout) console.log('(좌표를 자동 정리해서 파일에 저장했습니다)');
process.exit(errors.length ? 1 : 0);
