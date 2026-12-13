#!/usr/bin/env node
// テストケースの下書き(作業フォルダの cases/)から、エビデンスビューアが読む manifest.json を作る。
//   node build-manifest.mjs <作業フォルダ> --out <作業フォルダ>/evidence/<YYYY-MM-DD>-<内容>
//       正本。重なり(duplicateOf)を除き、cases/order.json の順(無ければ種別の順)に並べた、未実施の項目
//   node build-manifest.mjs <作業フォルダ> --trail
//       証跡。下書きの全件を種別の順に並べ、重なりも打ち消し線で残したものを cases/manifest.json に書く
//   node build-manifest.mjs <作業フォルダ> --out <正本のフォルダ> --retest --redo <id>,<id>
//       再テスト。同じフォルダの正本を作り直し、やり直さない項目の結果を引き継ぐ(ビューアのURLを変えないため)
// 形は ../reference/format.md。Node だけで動く(外のものを読み込まない)。

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SCHEMA = 'dev-workbench/evidence@1'
// 下書きのファイル名(<kind>.json)と、証跡・正本に並べる順
export const KINDS = ['setup', 'unit', 'integration', 'regression', 'acceptance', 'cleanup']
export const TEST_KINDS = ['unit', 'integration', 'regression', 'acceptance']
// 項目の正常系・異常系・境界(scenario)の値。check-cases.mjs と check-manifest.mjs が同じものを使う
export const SCENARIOS = ['normal', 'error', 'boundary']
export const SCENARIO_MESSAGE = `scenario は ${SCENARIOS.join(' / ')} のどれかにします`
// テストケースの中身。結果(result など)とは分けて比べる
export const CASE_FIELDS = ['title', 'priority', 'scenario', 'requirement', 'given', 'steps', 'expect', 'basis']
// 見せ方だけの欄。確かめる中身ではないので、再テストで前の結果を引き継ぐ時の比べには入れない(test-run/retest/SKILL.md の5.)。
// review(★)は CASE_FIELDS に無いので、もともと比べない
const PRESENTATION_FIELDS = ['scenario']
const RESULT_FIELDS = ['result', 'checks', 'note', 'video', 'image']
const PRIORITY_RANK = { low: 0, mid: 1, high: 2 }

export const list = value => [value ?? []].flat()

export function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  }
  catch (error) {
    throw new Error(`${path} を読めません: ${error.message}`)
  }
}

// 表の区切りの行。設計ビューア(app/_lib/md.js の TABLE_RULE)と同じ形で見分ける
const TABLE_RULE = /^\s*\|[\s:|-]+\|\s*$/

/** Markdown の表を、直前の `##` の見出しと一緒に取り出す。コードブロックの中は見ない */
export function parseTables(text) {
  // \| はセルの中の | として扱う(区切りにしない。md.js と同じ)
  const cells = line => line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, '|'))
  const tables = []
  let heading = ''
  let fence = null // 開いたコードブロックの記号(``` か ~~~ と、その数)
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const mark = line.match(/^\s*(`{3,}|~{3,})/)?.[1]
    if (mark && !fence) {
      fence = mark
      continue
    }
    if (fence) {
      if (mark && mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) fence = null
      continue
    }
    const title = line.match(/^##\s+(.+?)\s*#*\s*$/)
    if (title) heading = title[1]
    if (!line.trim().startsWith('|') || !TABLE_RULE.test(lines[i + 1] ?? '')) continue
    const table = { heading, header: cells(line), rows: [] }
    i += 2
    while (i < lines.length && lines[i].trim().startsWith('|')) table.rows.push(cells(lines[i++]))
    i--
    tables.push(table)
  }
  return tables
}

/**
 * 設計の受け入れ基準(作業フォルダの acceptance.md)を、受け入れの項目と要件にする。写しは作らない。
 * test.md の対応表で手段を「自動」とした AC は項目にせず、notes に残す。形は ../reference/format.md「設計の受け入れ基準から作る」
 */
export function readAcceptance(workDir) {
  const path = join(workDir, 'acceptance.md')
  if (!existsSync(path)) return null
  const errors = []
  const text = readFileSync(path, 'utf8')
  const title = text.match(/^#\s+(?:受け入れ基準[::]\s*)?(.+?)\s*$/m)?.[1]

  // test.md の AC と手段の表
  const means = new Map()
  const testPath = join(workDir, 'test.md')
  const testTables = existsSync(testPath)
    ? parseTables(readFileSync(testPath, 'utf8')).filter(table => table.header.includes('AC') && table.header.includes('手段'))
    : []
  for (const table of testTables) {
    const [ac, how] = ['AC', '手段'].map(name => table.header.indexOf(name))
    for (const row of table.rows) if (row[ac]) means.set(row[ac], row[how] ?? '')
  }

  const sections = []
  const requirements = []
  const automated = []
  const seen = new Set()
  const tables = parseTables(text).filter(table => table.header.includes('ID'))
  // AC の表(ID の列のある表)が1つも無く、test.md にも AC の表が無いのは、表の形になる前の書き方(チェックリスト)。
  // 作業途中のフォルダを止めないよう、読まずに前の流れ(plan.json の要件と cases/acceptance.json)に任せる
  if (!tables.length && !testTables.length) return { warning: 'acceptance.md に AC の表(ID・前提・操作・期待する結果)が無いので、受け入れの項目は acceptance.md から作りません(前の書き方の時は、今までどおり plan.json の要件と cases/acceptance.json で作ります。新しく書く時は、ひな形 design/templates/acceptance.md の表で書きます)' }
  if (!tables.length) errors.push('acceptance.md に AC の表がありません(test.md には AC の表があります)。ひな形 design/templates/acceptance.md の表(ID・前提・操作・期待する結果・spec.md の節)で書きます')
  for (const table of tables) {
    const column = name => table.header.findIndex(cell => cell === name)
    const [id, given, steps, expect] = ['ID', '前提', '操作', '期待する結果'].map(column)
    const spec = table.header.findIndex(cell => cell.includes('spec.md'))
    const missing = ['前提', '操作', '期待する結果'].filter(name => column(name) < 0)
    if (missing.length) {
      errors.push(`acceptance.md の「${table.heading || '見出しの無い'}」の表に、${missing.join('・')} の列がありません(列の名前はひな形 design/templates/acceptance.md のとおりにします)`)
      // 読めない表の AC も、あるものとして数える(test.md との食い違いのエラーを重ねて出さない)
      for (const row of table.rows) if (row[id]) seen.add(row[id])
      continue
    }
    const items = []
    for (const row of table.rows) {
      const ac = row[id] ?? ''
      const where = `acceptance.md ${ac || `「${table.heading}」の行`}`
      if (!/^AC\d+$/.test(ac)) {
        errors.push(`${where}: ID は AC01 の形にします`)
        continue
      }
      if (seen.has(ac)) errors.push(`${where}: ID が重なっています`)
      seen.add(ac)
      if (![given, steps, expect].every(index => row[index])) {
        errors.push(`${where}: 前提・操作・期待する結果のどれかが空です`)
        continue
      }
      if (testTables.length && !means.has(ac)) errors.push(`test.md: ${ac} が AC と手段の表にありません(すべての AC を載せます)`)
      if (/^自動/.test(means.get(ac) ?? '')) {
        automated.push(`${ac}(${means.get(ac)})`)
        continue
      }
      requirements.push({ id: ac, text: row[expect] })
      const item = {
        id: ac,
        title: row[expect],
        requirement: ac,
        priority: 'high',
        given: row[given],
        steps: row[steps].split(/\s*→\s*/).filter(Boolean),
      }
      if (spec >= 0 && row[spec]) item.basis = `spec.md の ${row[spec]}`
      items.push(item)
    }
    if (items.length) sections.push({ id: `ac${sections.length + 1}`, title: `受け入れ: ${table.heading || '受け入れ基準'}`, kind: 'acceptance', fromDesign: true, items })
  }
  // AC の表が無い時は、その1件のエラーだけを出す(test.md の AC ごとに重ねて出さない)
  if (tables.length) for (const ac of means.keys()) if (!seen.has(ac)) errors.push(`test.md: ${ac} が acceptance.md にありません`)
  const notes = automated.length ? [`自動のテストで確かめるので項目にしない受け入れ基準: ${automated.join('、')}(test.md)`] : []
  return { title, sections, requirements, notes, errors }
}

/** 作業フォルダの cases/ から、plan.json・種別ごとの下書き・order.json を読む。acceptance.md があれば、受け入れの項目はそこから作る */
export function loadCases(workDir) {
  const dir = join(workDir, 'cases')
  const found = readAcceptance(workDir)
  const acceptance = found?.sections ? found : null
  const warnings = found?.warning ? [found.warning] : []
  if (!existsSync(dir) && !acceptance) throw new Error(found?.warning ? `${dir} がありません。${found.warning}` : `${dir} がありません`)
  const read = name => existsSync(join(dir, name)) ? readJson(join(dir, name)) : null
  const files = KINDS.flatMap(kind => {
    const data = read(`${kind}.json`)
    if (kind === 'acceptance' && acceptance) {
      if (data) throw new Error('受け入れの項目が2か所にあります(acceptance.md の AC の表と cases/acceptance.json)。設計の受け入れ基準がある時は、項目を acceptance.md から作るので、cases/acceptance.json を消します')
      return [{ kind, name: 'acceptance.md', fromDesign: true, data: { sections: acceptance.sections } }]
    }
    return data ? [{ kind, name: `${kind}.json`, data }] : []
  })
  const plan = read('plan.json') ?? {}
  if (acceptance) {
    plan.title ??= acceptance.title
    plan.requirements = [...list(plan.requirements), ...acceptance.requirements]
    plan.notes = [...list(plan.notes), ...acceptance.notes]
  }
  return { dir, plan, files, order: read('order.json'), acceptanceErrors: acceptance?.errors ?? [], warnings }
}

/** 統合した項目の id。order.json で決めていなければ、元の id を + でつなぐ */
export const mergedId = entry => entry.id ?? list(entry.merge).join('+')

/**
 * 中身だけを取り出した文字列。前に作ったものと比べるのに使う(結果と note は比べない)。
 * 正本が下書きから作り直されているかの照合では、見せ方の欄(scenario)も比べる。
 * 再テストで前の結果を引き継ぐ時は content: true にし、見せ方の欄の違いをやり直しに数えない
 */
export const caseView = (item, { content = false } = {}) =>
  JSON.stringify([...CASE_FIELDS, 'duplicateOf']
    .filter(key => item[key] !== undefined && !(content && PRESENTATION_FIELDS.includes(key)))
    .map(key => [key, item[key]]))

export const hasResults = manifest =>
  (manifest.sections ?? []).some(section => (section.items ?? []).some(item => item.result !== undefined || item.video || item.image))

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 下書きから manifest を組み立てる。ファイルは書かない */
export function buildManifest({ plan, files, order }, { trail = false } = {}) {
  const sections = files.flatMap(file => (file.data.sections ?? []).map(section => ({ ...section, kind: file.kind })))
  const cases = new Map()
  for (const section of sections) {
    for (const item of section.items ?? []) cases.set(item.id, { item, kind: section.kind })
  }
  // 重なり(duplicateOf)をたどって、行う項目の id にする
  const activeId = id => {
    const seen = new Set()
    let current = id
    while (cases.get(current)?.item.duplicateOf) {
      if (seen.has(current)) return null
      seen.add(current)
      current = cases.get(current).item.duplicateOf
    }
    return cases.has(current) ? current : null
  }

  const groups = trail ? null : order?.groups ?? null
  const finalIds = new Map() // 下書きの id → 正本の id
  const keyed = new Map() // key → { id, position }
  const positions = new Map() // order.json の項目 → 並びの位置
  for (const section of sections) {
    if (groups && TEST_KINDS.includes(section.kind)) continue
    for (const item of section.items ?? []) if (!item.duplicateOf) finalIds.set(item.id, item.id)
  }
  let position = 0
  for (const group of groups ?? []) {
    for (const entry of group.cases ?? []) {
      positions.set(entry, position)
      if (typeof entry === 'string') {
        if (!finalIds.has(entry)) finalIds.set(entry, entry)
      }
      else {
        const id = mergedId(entry)
        for (const origin of list(entry.merge)) if (!finalIds.has(origin)) finalIds.set(origin, id)
        if (entry.key) keyed.set(entry.key, { id, position })
      }
      position++
    }
  }

  // 本文の中の id を正本の id に書き換え、統合した項目の @key を、前にある項目の id に置き換える
  const idPattern = cases.size
    ? new RegExp(`(?<![\\w-])(${[...cases.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp).join('|')})(?![\\w-])`, 'g')
    : null
  const rewriteText = (text, at) => {
    let result = text
    if (!trail && idPattern) result = result.replace(idPattern, id => finalIds.get(activeId(id) ?? id) ?? id)
    if (at !== undefined) {
      result = result.replace(/@([A-Za-z0-9-]+)/g, (match, key) => {
        const target = keyed.get(key)
        if (!target) return match
        if (target.position >= at) throw new Error(`@${key} は自分自身か後ろの項目を指しています。前にある項目だけを指せます`)
        return target.id
      })
    }
    return result
  }
  const rewrite = (value, at) => Array.isArray(value) ? value.map(entry => rewriteText(String(entry), at)) : rewriteText(String(value), at)

  const toItem = (source, kind) => {
    const item = { id: source.id }
    for (const key of CASE_FIELDS) {
      if (source[key] === undefined || source[key] === null || source[key] === '') continue
      item[key] = ['priority', 'scenario', 'requirement', 'basis'].includes(key) ? source[key] : rewrite(source[key])
    }
    if (trail && source.duplicateOf) item.duplicateOf = source.duplicateOf
    if (source.noScreen) item.note = `画面で確かめられない理由: ${source.noScreen}`
    // 受け入れの行う項目に、見てほしい(★)を付ける。行わない項目には付けない
    if (kind === 'acceptance' && !source.duplicateOf) item.review = true
    return item
  }

  const mergedItem = entry => {
    const at = positions.get(entry)
    const origins = list(entry.merge).map(id => {
      const found = cases.get(id)
      if (!found) throw new Error(`order.json の統合した項目の ${id} が下書きにありません`)
      if (found.item.duplicateOf) throw new Error(`order.json の統合した項目に、行わない項目 ${id} があります(duplicateOf: ${found.item.duplicateOf})`)
      return found
    })
    const item = { id: mergedId(entry), title: rewrite(entry.title, at) }
    item.priority = entry.priority ?? origins
      .map(found => found.item.priority)
      .filter(priority => priority in PRIORITY_RANK)
      .reduce((highest, priority) => PRIORITY_RANK[priority] > PRIORITY_RANK[highest] ? priority : highest, 'low')
    const requirements = [...new Set(origins.flatMap(found => list(found.item.requirement)))]
    if (requirements.length) item.requirement = requirements.length === 1 ? requirements[0] : requirements
    for (const key of ['given', 'steps', 'expect']) if (entry[key] !== undefined) item[key] = rewrite(entry[key], at)
    const bases = origins.filter(found => found.item.basis).map(found => `${found.item.id}: ${list(found.item.basis).join(' / ')}`)
    if (bases.length) item.basis = bases.join('\n')
    if (entry.scenario !== undefined) item.scenario = entry.scenario
    item.note = `まとめた項目: ${list(entry.merge).join(', ')}`
    if (origins.some(found => found.kind === 'acceptance')) item.review = true
    return { item, kinds: origins.map(found => found.kind) }
  }

  const notes = [...list(plan.notes)]
  for (const excluded of list(plan.excluded)) notes.push(`確かめないこと: ${excluded.title}(${excluded.reason})`)
  const out = []
  const pushSection = section => {
    const items = (section.items ?? []).filter(item => trail || !item.duplicateOf).map(item => toItem(item, section.kind))
    if (!items.length) return
    out.push({ title: section.title, kind: section.kind, items })
    for (const note of list(section.notes)) notes.push(`${section.title}: ${note}`)
  }
  const pushGroup = group => {
    const kinds = new Set()
    const items = (group.cases ?? []).map(entry => {
      if (typeof entry !== 'string') {
        const { item, kinds: originKinds } = mergedItem(entry)
        originKinds.forEach(kind => kinds.add(kind))
        return item
      }
      const found = cases.get(entry)
      if (!found) throw new Error(`order.json の ${entry} が下書きにありません`)
      if (found.item.duplicateOf) throw new Error(`order.json に、行わない項目 ${entry} があります(duplicateOf: ${found.item.duplicateOf})`)
      kinds.add(found.kind)
      return toItem(found.item, found.kind)
    })
    const section = { title: `${String(group.id).toUpperCase()} ${group.title}${group.who ? `(${group.who})` : ''}` }
    if (kinds.size === 1) section.kind = [...kinds][0]
    if (group.flow === true) section.flow = true
    section.items = items
    out.push(section)
    if (group.note) notes.push(`${section.title}: ${group.note}`)
  }

  if (!groups) {
    sections.forEach(pushSection)
  }
  else {
    sections.filter(section => section.kind === 'setup').forEach(pushSection)
    groups.filter(group => group.afterCleanup !== true).forEach(pushGroup)
    // 種別の節の説明は、行う項目が残っている節のものだけを出す
    for (const section of sections.filter(section => TEST_KINDS.includes(section.kind))) {
      if ((section.items ?? []).some(item => !item.duplicateOf)) for (const note of list(section.notes)) notes.push(`${section.title}: ${note}`)
    }
    sections.filter(section => section.kind === 'cleanup').forEach(pushSection)
    groups.filter(group => group.afterCleanup === true).forEach(pushGroup)
  }

  const manifest = { schema: SCHEMA, title: trail ? `${plan.title ?? 'テストケース'}(下書きの全件)` : plan.title ?? 'テストケース' }
  if (plan.source) manifest.source = plan.source
  if (notes.length) manifest.notes = notes
  if (list(plan.requirements).length) manifest.requirements = plan.requirements
  manifest.sections = out
  if (!trail && list(plan.attachments).length) manifest.attachments = plan.attachments.map(({ title, file }) => ({ title, file }))
  return manifest
}

const today = () => {
  const now = new Date()
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-')
}

/**
 * 同じフォルダの前の正本から、やり直さない項目の結果を引き継ぐ。やり直す項目の結果は外す(未実施に戻す)。
 * 前の正本が指していて、新しい正本が指さないファイル(やり直す項目の動画・画像と添付)は消し、消した名前を返す
 */
function carryOver(manifest, outDir, redo) {
  const path = join(outDir, 'manifest.json')
  if (!existsSync(path)) throw new Error(`${path} がありません。--retest は、結果を書いた正本のフォルダに使います`)
  const old = readJson(path)
  const oldItems = new Map((old.sections ?? []).flatMap(section => section.items ?? []).map(item => [String(item.id), item]))
  const items = manifest.sections.flatMap(section => section.items)
  const ids = new Set(items.map(item => item.id))
  for (const id of redo) if (!ids.has(id)) throw new Error(`--redo の ${id} が、今のテストケースにありません`)

  const carried = items.filter(item => !redo.has(item.id) && oldItems.get(item.id)?.result !== undefined)
  const changed = carried.filter(item => caseView(oldItems.get(item.id), { content: true }) !== caseView(item, { content: true })).map(item => item.id)
  if (changed.length) throw new Error(`中身が前回と変わった項目は、やり直しが要ります。--redo に足します: ${changed.join(', ')}`)

  const keep = file => {
    if (!existsSync(join(outDir, file))) throw new Error(`${join(outDir, file)} がありません(引き継ぐ項目のファイル)`)
  }
  for (const item of carried) {
    const was = oldItems.get(item.id)
    for (const key of RESULT_FIELDS) if (was[key] !== undefined) item[key] = was[key]
    for (const file of [item.video, item.image]) if (file) keep(file)
  }
  // 項目ごとの添付は、title を項目の id で始める決まり。やり直す項目のものは引き継がない
  const forRedo = title => [...redo].some(id => title === id || title.startsWith(`${id} `))
  for (const attachment of old.attachments ?? []) {
    if (forRedo(String(attachment.title ?? ''))) continue
    if ((manifest.attachments ?? []).some(entry => entry.file === attachment.file)) continue
    keep(attachment.file)
    ;(manifest.attachments ??= []).push(attachment)
  }
  for (const id of oldItems.keys()) if (!ids.has(id)) console.log(`注意  前回の ${id} は、今のテストケースにありません(結果を引き継いでいません)`)

  if (old.recordedAt) manifest.recordedAt = old.recordedAt
  // 前の正本の notes のうち、下書きから作るもの(plan.json・節・グループの説明)に無い行は、テストを行った回の記録(test-run の「実施 …」、
  // 前の再テストの行など)なので残す。下書きの説明を書き換えた時の前の文も残るので、要らなければ手で消す
  const base = new Set(list(manifest.notes))
  const runs = list(old.notes).filter(note => !base.has(note))
  const commit = manifest.source?.commit ? `、${manifest.source.commit}` : ''
  manifest.notes = [...list(manifest.notes), ...runs,
    `再テスト ${today()}${commit}: やり直す項目 ${[...redo].join(', ') || 'なし'}。ほかの ${carried.length} 件は前の結果のまま`]

  // 前の正本が指していて、新しい正本が指さないファイルを消す(撮り直しで要らなくなったもの)
  const referenced = manifest => [
    ...(manifest.sections ?? []).flatMap(section => (section.items ?? []).flatMap(item => [item.video, item.image])),
    ...(manifest.attachments ?? []).map(attachment => attachment.file),
  ].filter(file => typeof file === 'string' && file)
  const still = new Set(referenced(manifest))
  const removed = [...new Set(referenced(old))].filter(file => !still.has(file) && existsSync(join(outDir, file)))
  for (const file of removed) rmSync(join(outDir, file))
  return removed
}

function countResults(manifest) {
  const summary = { ok: 0, partial: 0, ng: 0 }
  for (const section of manifest.sections) for (const item of section.items) if (item.result in summary) summary[item.result] += 1
  return summary
}

const writeJson = (path, data) => writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`)

function main(argv) {
  const usage = '使い方: node build-manifest.mjs <作業フォルダ> (--trail | --out <フォルダ> [--retest [--redo <id>,<id>]] [--force])'
  const workDir = argv[0]
  const value = flag => argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : null
  if (!workDir || workDir.startsWith('--') || (!argv.includes('--trail') && !value('--out'))) throw new Error(usage)
  const data = loadCases(resolve(workDir))
  for (const warning of data.warnings) console.log(`注意  ${warning}`)
  if (data.acceptanceErrors.length) throw new Error(`acceptance.md・test.md を直します(check-cases.mjs で一覧が出ます): ${data.acceptanceErrors.join(' / ')}`)

  if (argv.includes('--trail')) {
    mkdirSync(data.dir, { recursive: true })
    const path = join(data.dir, 'manifest.json')
    writeJson(path, buildManifest(data, { trail: true }))
    console.log(`${path} を書きました(証跡)`)
  }

  const outDir = value('--out')
  if (!outDir) return
  const manifest = buildManifest(data)
  const target = join(outDir, 'manifest.json')
  const retest = argv.includes('--retest')
  if (argv.includes('--redo') && !retest) throw new Error('--redo は --retest と一緒に使います')
  if (retest && argv.includes('--force')) throw new Error('--retest と --force は一緒に使いません(--force は前の結果を捨てます)')
  if (!retest && existsSync(target) && !argv.includes('--force') && hasResults(readJson(target))) {
    throw new Error(`${target} には結果があるので上書きしません。やり直す時は --retest --redo <id>,<id> で、同じフォルダに作り直します`)
  }
  mkdirSync(outDir, { recursive: true })
  for (const attachment of manifest.attachments ?? []) {
    const source = join(data.dir, attachment.file)
    if (!existsSync(source)) throw new Error(`plan.json の添付 ${source} がありません`)
    copyFileSync(source, join(outDir, attachment.file))
  }
  let removed = []
  if (retest) {
    const redo = new Set(String(value('--redo') ?? '').split(',').map(id => id.trim()).filter(Boolean))
    removed = carryOver(manifest, resolve(outDir), redo)
  }
  if (hasResults(manifest)) manifest.summary = countResults(manifest)
  writeJson(target, manifest)
  const count = manifest.sections.reduce((sum, section) => sum + section.items.length, 0)
  console.log(`${target} を書きました(${manifest.sections.length} 節、${count} 項目)`)
  if (removed.length) console.log(`消したファイル(要らなくなったもの。Drive でもゴミ箱に移します): ${removed.join(', ')}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2))
  }
  catch (error) {
    console.error(`エラー ${error.message}`)
    process.exit(1)
  }
}
