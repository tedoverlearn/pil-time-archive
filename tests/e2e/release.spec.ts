import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { expect, type Page } from '@playwright/test'
import type { Chapter, Puzzle } from '../../src/content/model'
import { test } from './preview'

const chapters = ['prologue', 'italy', 'port', 'schools', 'modern', 'digital'].map((file) =>
  JSON.parse(readFileSync(new URL('../../src/content/chapters/' + file + '.json', import.meta.url), 'utf8')) as Chapter)
const variants = JSON.parse(readFileSync(new URL('../../src/content/counterfactuals.json', import.meta.url), 'utf8')) as Puzzle[]
const offlineFile = process.env.PIL_OFFLINE_HTML
const entry = offlineFile ? pathToFileURL(offlineFile).href : '/'

test.use({ offline: Boolean(offlineFile) })

async function openRoute(page: Page, route?: string) {
  await page.goto(route === undefined ? entry : `${entry}#/${route}`)
}

// These choices come from the reviewed case analyses, independently of the game's answer keys.
const choices: Record<string, (string | null)[]> = {
  'Q00-01': ['约定甲国法院专属受理', '合同选择乙国法', '乙国有可供执行的财产'],
  'Q00-02': ['退回并注明尚无判决', '案卷目录'],
  'Q00-03': ['盖尤斯区分共同规则和一地特有法', '阿戈巴德材料显示多种法律并存', null],
  'Q01-01': ['摩德纳案桌上如何听取证人', '博洛尼亚订立的合同约定了什么义务', '约定在摩德纳交货，但羊毛迟到了'],
  'Q01-02': ['摩德纳', '审理地', '博洛尼亚', '合同订立地', '摩德纳', '约定履行地', '退回异常索引'],
  'Q01-03': ['已经找到判断各争点所用的联系', '仍需查地方习惯'],
  'Q02-01': ['暂居仍受甲地法约束，依题设有效取得债权'],
  'Q02-02': ['请说明当地权力或居民权利何处受损', '权利的跨地效果在乙地另行审查'],
  'Q02-03': ['重审乙地接纳及其范围'],
  'Q03-01': ['外地法凭什么在法院地发生效力', '按法律关系性质找适当归属', '属人事项为何可联系国籍'],
  'Q03-02': ['须另查甲国冲突规范', '尚不能推出准据法', '住所', '依甲法已达门槛', '国籍', '依乙法未达门槛'],
  'Q03-03': ['更换为乙法连接，23 岁未达门槛', '国籍一项及原结果维持'],
  'Q04-01': ['事故地联系，可能关联行车标准', '纽约对该赔偿争点的联系和利益', '本案处理的特定选法问题', '退回：该裁判尚未判定过失'],
  'Q04-02': ['过失与赔偿额尚未裁判', '已判定赔偿额'],
  'Q04-03': ['选择甲国法院', '选择乙法', '资产在乙国且有甲国判决', '交易为工业泵买卖', '在乙国申请承认及执行，依相应条件审查'],
  'Q04-04': ['把排他选院与判决流通连接起来', '审查外国判决能否流通', '统一适用范围内的销售实体规则', '跨境程序协助'],
  'Q05-01': ['仅说明网页可见', '指向甲国市场的线索', '指向甲国市场的线索', '争议交易与该活动的联系'],
  'Q05-02': ['管辖文本、市场指向与交易联系', '《罗马 I 条例》第 6 条的适用条件与保护', '可以选择，条件具备时保留无选择时的不可协议排除保护'],
  'Q05-03': ['限额、两条指令及托管合同', '代理权限和自动化订约规则的国内采纳', '第三人入账，资产和系统均未载明法律', '第三人取得要件', '有无独立侵权和直接损害', '直接损害地', '退回「全部办结」'],
  'Q05-04': ['现实规范，有法域和事项边界', '原则方案', '示范法备选条款', '题设未查明', '核合格发行人及公开可辨识的法定所在地'],
  'Q05-05': ['授权范围', '操作', '已出现的效果', '阻止后续发布'],
  'Q05-06A': ['能力判断随新住所改变', '按原国籍维持'],
  'Q05-06B': ['判决流通审查的起点', '保留原卷尚无判决'],
}

const order: Record<string, string[]> = {
  'Q04-02': ['在纽约起诉', '下级法院依安大略规则驳回', '上诉法院撤销裁判并拒绝驳回动议'],
  'Q05-05': ['程见微批准馆内目录预览', '页灯写入待发布索引', '顾遥收到错误试阅预览', '程见微暂停原定对外公开'],
}

async function solve(page: Page, task: Puzzle) {
  const desk = page.getByRole('region', { name: task.title, exact: true })
  await expect(desk).toBeVisible()
  if (task.sortGroup) {
    const cards = desk.getByRole('listitem').filter({ has: page.getByRole('button', { name: '上移', exact: true }) })
    for (const [index, label] of order[task.id].entries()) {
      const card = cards.filter({ hasText: label })
      const position = await card.evaluate((item) => [...item.parentElement!.children].indexOf(item))
      for (let count = position; count > index; count--) await card.getByRole('button', { name: '上移', exact: true }).click()
    }
  }
  const fields = task.rows.flatMap((row) => row.slots
    .filter((slot) => slot.groupId !== task.sortGroup)
    .map((slot) => ({ row: row.label, group: task.groups.find((group) => group.id === slot.groupId)!.title })))
  expect(choices[task.id], task.id).toHaveLength(fields.length)
  for (const [index, { row, group }] of fields.entries()) {
    const label = choices[task.id][index]
    if (!label) continue
    if ((task.mode ?? 'slots') === 'slots') {
      await desk.getByRole('button', { name: label, exact: true }).click()
      await desk.getByRole('button', { name: row + ' · ' + group, exact: true }).click()
    } else {
      await desk.getByRole('region', { name: row, exact: true }).getByRole('group', { name: group, exact: true })
        .getByRole('button', { name: label, exact: true }).click()
    }
  }
  await desk.getByRole('button', { name: '核对案卷', exact: true }).click()
  await expect(desk.getByText('已核对', { exact: true })).toBeVisible()
}

test('交付走查：由空档独立完成 21 道主线任务、两条副本和签发', async ({ page }) => {
  test.setTimeout(150_000)
  const failures: string[] = []
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') failures.push(message.text()) })
  page.on('response', (response) => { if (response.status() >= 400) failures.push(response.url() + ' ' + response.status()) })
  if (offlineFile) page.on('request', (request) => { if (/^https?:/.test(request.url())) failures.push(request.url()) })

  await openRoute(page)
  await page.getByRole('link', { name: '开始调查' }).click()
  await page.getByLabel('调查员称呼').fill('首次试玩')
  await page.getByRole('button', { name: '领取通行证' }).click()
  await page.getByRole('link', { name: '接手这份案卷' }).click()

  for (const chapter of chapters) {
    await test.step(chapter.title, async () => {
      const entry = chapter.id === 'CH01' ? '进入抄写室调查' : '进入' + chapter.location
      await page.getByRole('button', { name: entry, exact: true }).click()
      let node: string | null = chapter.firstScene
      while (node) {
        const scene = chapter.dialogue.find((item) => item.id === node)!
        const choice: { label: string; next: string | null } = scene.choices.at(-1)!
        await expect(page.getByRole('blockquote')).toContainText(scene.text)
        await page.getByRole('button', { name: choice.label, exact: true }).click()
        node = choice.next
      }
      await expect(page.getByRole('heading', { name: '案卷与评注' })).toBeVisible()
      await page.getByRole('button', { name: '开始校勘', exact: true }).click()
      for (const [index, question] of chapter.questions.entries()) {
        await solve(page, question)
        await page.getByRole('button', { name: index === chapter.questions.length - 1 ? '归档并查看回执' : '继续校勘', exact: true }).click()
      }
      await expect(page.getByText('章节通关', { exact: true })).toBeVisible()
      await expect(page.getByText('已核对', { exact: true })).toHaveCount(chapter.questions.length)
      await page.getByRole('link', { name: /继续主线|前往最终签发桌/ }).click()
    })
  }
  await expect(page.getByRole('heading', { name: '签发最后回执' })).toBeVisible()
  for (const [index, variant] of variants.entries()) {
    await page.getByRole('radio', { name: index === 0 ? /住所变化/ : /维修卷副本/ }).check()
    await solve(page, variant)
  }
  await page.getByText('原维修卷 · 三问与判决状态', { exact: true }).click()
  await expect(page.getByText('原卷仍无判决。', { exact: false })).toBeVisible()
  await page.getByRole('radio', { name: '并列归档' }).check()
  await page.getByLabel('已核结论').selectOption('no-judgment')
  await page.getByLabel('假设卷待核条件').selectOption('domestic-adoption')
  await page.getByRole('button', { name: '签发回执' }).click()
  await expect(page.getByRole('heading', { name: '三联开架' })).toBeVisible()
  await expect(page.getByRole('banner').getByText('调查已保存')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: '三联开架' })).toBeVisible()

  await test.step('核验六个重访页及全部馆藏链接', async () => {
    for (const chapter of chapters) {
      await openRoute(page, 'practice/' + chapter.id)
      await expect(page.getByRole('heading', { name: '重访练习', exact: true })).toBeVisible()
      await expect(page.getByRole('heading', { name: chapter.questions[0].title, exact: true })).toBeVisible()
    }
    const entries = new Map<string, string>()
    for (const shelf of ['案件档案', '人物图鉴', '理论卡牌']) {
      await openRoute(page, 'collection')
      await page.getByRole('button', { name: new RegExp('^' + shelf) }).click()
      await expect(page.getByRole('button', { name: new RegExp('^' + shelf) })).toHaveAttribute('aria-pressed', 'true')
      for (const item of await page.locator('main h2 a').evaluateAll((links) =>
        links.map((link) => ({ path: link.getAttribute('href')!, title: link.textContent! })))) {
        entries.set(item.path, item.title)
      }
    }
    expect(entries.size).toBe(46)
    for (const [path, title] of entries) {
      await page.goto(entry + path)
      await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
    }
    await openRoute(page, 'timeline')
    await expect(page.getByRole('heading', { name: '历史时间轴', exact: true })).toBeVisible()
    await page.getByLabel('阅读范围').selectOption('CH01')
    await expect(page.getByRole('heading', { name: '13—14 世纪', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: '2035 年', exact: true })).toHaveCount(0)
  })

  await test.step('窄屏与宽屏显示检查', async () => {
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 850 })
      for (const [route, title] of [
        ['', 'PIL时空档案局'], ['archive', '档案局'], ['chapters', '历史地图'],
        ['collection?shelf=people', '馆藏'], ['collection/C05B', '2035 年自动托管的两次指令'],
        ['timeline', '历史时间轴'], ['achievements', '调查成就'], ['finale', '三联开架'],
      ]) {
        await openRoute(page, route)
        await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth), route + ' @ ' + width).toBeLessThanOrEqual(width)
      }
      await page.getByRole('button', { name: '设置', exact: true }).click()
      await expect(page.getByRole('dialog', { name: '体验设置' })).toBeVisible()
      await page.keyboard.press('Escape')
    }
  })
  expect(failures).toEqual([])
})

test('浏览器从损坏的主档恢复近一次备份，后续修改仍可保存', async ({ page }) => {
  await openRoute(page)
  await page.getByRole('link', { name: '开始调查' }).click()
  await page.getByRole('button', { name: '领取通行证' }).click()
  await page.getByRole('link', { name: '接手这份案卷' }).click()
  await page.getByRole('button', { name: '进入阅档室' }).click()
  for (const name of ['翻看维修卷目录', '核对预览的权限', '打开维修案与历史旁证', '开始校勘']) {
    await page.getByRole('button', { name, exact: true }).click()
  }
  const saved = page.getByRole('banner').getByText('调查已保存')
  await page.getByRole('button', { name: '约定甲国法院专属受理', exact: true }).click()
  const forum = page.getByRole('button', { name: '谁受理 · 文件', exact: true })
  await forum.click()
  await expect(saved).toBeVisible()
  await page.getByRole('button', { name: '合同选择乙国法', exact: true }).click()
  const law = page.getByRole('button', { name: '按什么法 · 文件', exact: true })
  await law.click()
  await expect(saved).toBeVisible()

  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('pil-time-archive', 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('snapshots', 'readwrite')
        const store = tx.objectStore('snapshots')
        const active = store.get('current')
        active.onsuccess = () => store.put({ ...active.result, progress: null }, 'current')
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
    } finally {
      db.close()
    }
  })
  await page.reload()
  await expect(page.getByText('已从上一个完整档案恢复。')).toBeVisible()
  await expect(forum).toContainText('约定甲国法院专属受理')
  await expect(law).toContainText('放入材料')
  await page.getByRole('button', { name: '合同选择乙国法', exact: true }).click()
  await law.click()
  await expect(saved).toBeVisible()
  await page.reload()
  await expect(law).toContainText('合同选择乙国法')
})
