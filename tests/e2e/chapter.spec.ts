import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { test } from './preview'
import type { Chapter } from '../../src/content/model'

const laterChapters = ['port', 'schools', 'modern', 'digital'].map((name) =>
  JSON.parse(readFileSync(new URL('../../src/content/chapters/' + name + '.json', import.meta.url), 'utf8')) as Chapter)

async function startInvestigation(page: Page, name?: string) {
  await page.goto('/')
  await page.getByRole('link', { name: '开始调查' }).click()
  if (name) await page.getByLabel('调查员称呼').fill(name)
  await page.getByRole('button', { name: '领取通行证' }).click()
  await expect(page.getByRole('heading', { name: '档案局', exact: true })).toBeVisible()
}

async function openDesk(page: Page, branch: 'contract' | 'hearing') {
  await page.getByRole('button', { name: '进入抄写室调查' }).click()
  await page.getByRole('button', { name: '进入抄写室', exact: true }).click()
  await page.getByRole('button', { name: branch === 'contract' ? '先问这笔交易在哪里订立' : '先问是哪一地的法院在听证' }).click()
  await expect(page.getByRole('blockquote')).toContainText(branch === 'contract' ? '契约在博洛尼亚写成' : '听证在摩德纳')
  await page.getByRole('button', { name: '摊开三页卷纸' }).click()
  await page.getByRole('button', { name: '查阅评注与案卷' }).click()
  await expect(page.getByRole('heading', { name: '案卷与评注' })).toBeVisible()
  await expect(page.getByText('基于历史背景改编的教学案例')).toBeVisible()
  await page.getByRole('button', { name: '开始校勘' }).click()
}

async function place(page: Page, card: string, slot: string) {
  await page.getByRole('button', { name: card, exact: true }).click()
  await page.getByRole('button', { name: slot, exact: true }).click()
}

async function expectSaved(page: Page) {
  await expect(page.getByRole('banner').getByText('调查已保存')).toBeVisible()
}

async function guideQuestion(page: Page, last: boolean) {
  await page.getByRole('button', { name: '查看示范' }).click()
  await page.getByRole('button', { name: '按示范复原' }).click()
  await page.getByRole('button', { name: last ? '归档并查看回执' : '继续校勘' }).click()
}

async function openPrologue(page: Page) {
  await page.getByRole('button', { name: '进入阅档室' }).click()
  await page.getByRole('button', { name: '翻看维修卷目录' }).click()
  await page.getByRole('button', { name: '核对预览的权限' }).click()
  await page.getByRole('button', { name: '打开维修案与历史旁证' }).click()
  await page.getByRole('button', { name: '开始校勘' }).click()
}

async function unlockItaly(page: Page) {
  await page.getByRole('link', { name: '接手这份案卷' }).click()
  await openPrologue(page)
  for (let index = 0; index < 3; index++) await guideQuestion(page, index === 2)
}

test('桌面调查完整通关，答错后保留正确项，刷新续玩后领取五件奖励', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })

  await test.step('登记、访问历史地图、通过对话和阅读进入校勘', async () => {
    await startInvestigation(page, '林舟')
    await expect(page.getByRole('heading', { name: '林舟' })).toBeVisible()
    await unlockItaly(page)
    await page.getByRole('link', { name: '历史地图', exact: true }).click()
    await page.getByRole('link', { name: '查看章节案卷' }).click()
    await openDesk(page, 'contract')
  })

  await test.step('拖放、错误反馈、刷新续玩', async () => {
    await page.getByRole('button', { name: '摩德纳案桌上如何听取证人' })
      .dragTo(page.getByRole('button', { name: '程序 · 证据碎片' }))
    await expect(page.getByRole('button', { name: '程序 · 证据碎片' })).toContainText('摩德纳案桌上如何听取证人')
    await place(page, '约定在摩德纳交货，但羊毛迟到了', '合同本身 · 证据碎片')
    await page.getByRole('button', { name: '核对案卷' }).click()
    await expect(page.getByRole('button', { name: '程序 · 证据碎片' })).toBeDisabled()
    await expect(page.getByText('已保留正确的栏位。请复核标出的材料。')).toBeVisible()
    await expectSaved(page)
    await page.reload()
    await expect(page.getByRole('button', { name: '程序 · 证据碎片' })).toBeDisabled()
    await expect(page.getByRole('button', { name: '合同本身 · 证据碎片' })).toContainText('约定在摩德纳交货')
    await place(page, '博洛尼亚订立的合同约定了什么义务', '合同本身 · 证据碎片')
    await place(page, '约定在摩德纳交货，但羊毛迟到了', '履行迟延 · 证据碎片')
    await page.getByRole('button', { name: '核对案卷' }).click()
    await expect(page.getByRole('heading', { name: '校勘说明' })).toBeVisible()
    await page.getByText('查看出处', { exact: true }).click()
    await expect(page.getByRole('link', { name: /Bartolo on the Conflict of Laws/ })).toBeVisible()
    await page.getByRole('button', { name: '继续校勘' }).click()
  })

  await test.step('独立完成地点匹配和结论，回执及馆藏刷新可读', async () => {
    await place(page, '摩德纳', '程序 · 听取证人 · 地点')
    await place(page, '审理地', '程序 · 听取证人 · 连接理由')
    await place(page, '博洛尼亚', '合同 · 原有的交付义务 · 地点')
    await place(page, '合同订立地', '合同 · 原有的交付义务 · 连接理由')
    await place(page, '摩德纳', '迟延 · 没有按时交货 · 地点')
    await place(page, '约定履行地', '迟延 · 没有按时交货 · 连接理由')
    await place(page, '退回异常索引', '异常索引：「三个争点全看订约地」 · 异常批注处置')
    await page.getByRole('button', { name: '核对案卷' }).click()
    await expect(page.getByText('成就解锁', { exact: true })).toBeVisible()
    await expect(page.getByText('同地异因', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: '继续校勘' }).click()
    await place(page, '已经找到判断各争点所用的联系', '释文结论 · 结论候选')
    await place(page, '仍需查地方习惯', '仍需核查 · 应附的限定')
    await page.getByRole('button', { name: '核对案卷' }).click()
    await page.getByRole('button', { name: '归档并查看回执' }).click()
    await expect(page.getByRole('heading', { name: '三份卷宗，已归档' })).toBeVisible()
    await expect(page.getByText('已核对', { exact: true })).toHaveCount(3)
    await expectSaved(page)
    await page.reload()
    await page.getByRole('link', { name: '重访练习' }).click()
    await place(page, '约定在摩德纳交货，但羊毛迟到了', '合同本身 · 证据碎片')
    await page.getByRole('link', { name: '返回已归档回执' }).click()
    await expect(page.getByText('已核对', { exact: true })).toHaveCount(3)
    await page.getByRole('link', { name: '打开馆藏' }).click()
    await expect(page.getByText('调查员 林舟 已收录 15 件资料。')).toBeVisible()
    await page.getByRole('button', { name: /人物图鉴/ }).click()
    await expect(page.getByRole('heading', { name: '巴托鲁斯' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '阿库尔修斯' })).toBeVisible()
    await page.getByRole('link', { name: '时空档案局首页' }).click()
    await page.getByRole('link', { name: '继续调查' }).click()
    await expect(page.getByRole('heading', { name: '荷兰商人的外交博弈' })).toBeVisible()
    expect(errors).toEqual([])
  })
})

test('320px 触控视口可查看提示、按示范通关，无横向溢出', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 320, height: 780 },
    isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const expectNoOverflow = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  }
  try {
    await startInvestigation(page, '窄屏调查员')
    await expectNoOverflow()
    await unlockItaly(page)
    await page.getByRole('link', { name: /继续主线/ }).tap()
    await openDesk(page, 'hearing')
    await expectNoOverflow()
    await page.getByRole('button', { name: '跳到本题' }).tap()
    await expect(page.getByRole('heading', { name: '拼回三份原件' })).toBeFocused()
    await page.getByRole('button', { name: '查看提示' }).tap()
    await expect(page.getByText('三张纸都涉及同一批羊毛。', { exact: false })).toBeVisible()
    for (const title of ['拼回三份原件', '一座城的两个联系', '可写进释文的结论']) {
      await expect(page.getByRole('heading', { name: title })).toBeVisible()
      await page.getByRole('button', { name: '查看示范' }).tap()
      await page.getByRole('button', { name: '按示范复原' }).tap()
      await expectNoOverflow()
      await page.getByRole('button', {
        name: title === '可写进释文的结论' ? '归档并查看回执' : '继续校勘',
      }).tap()
    }
    await expect(page.getByRole('heading', { name: '三份卷宗，已归档' })).toBeVisible()
    await expect(page.getByText('经提示形成', { exact: true })).toHaveCount(3)
    await expectNoOverflow()
  } finally {
    await context.close()
  }
})

test('深链接遵守进度，键盘可以放置材料，跨标签页载入新存档', async ({ page, context }) => {
  await page.goto('/#/chapters/CH01/receipt')
  await expect(page.getByRole('heading', { name: '领取调查员通行证' })).toBeVisible()
  await page.getByRole('button', { name: '领取通行证' }).click()
  await expectSaved(page)
  await page.goto('/#/play/CH01/Q01-03')
  await expect(page.getByRole('heading', { name: '章节尚未开放' })).toBeVisible()
  await page.goto('/#/archive')
  const other = await context.newPage()
  await other.goto('/#/archive')
  await expectSaved(other)
  await page.getByRole('link', { name: '接手这份案卷' }).click()
  await openPrologue(page)
  await expectSaved(page)

  await other.getByRole('link', { name: '接手这份案卷' }).click()
  await other.getByRole('button', { name: '进入阅档室' }).click()
  await expect(other.getByText('另一张标签页已经保存了更新的档案。', { exact: false })).toBeVisible()
  await other.getByRole('button', { name: '载入最新存档' }).click()
  await other.getByRole('link', { name: '时空档案局首页' }).click()
  await other.getByRole('link', { name: '继续调查' }).click()
  await expect(other.getByRole('heading', { name: '材料归栏' })).toBeVisible()
  const card = other.getByRole('button', { name: '约定甲国法院专属受理' })
  await card.press('Space')
  await expect(card).toHaveAttribute('aria-pressed', 'true')
  await card.press('Escape')
  await expect(card).toHaveAttribute('aria-pressed', 'false')
  await card.press('Space')
  await other.getByRole('button', { name: '谁受理 · 文件' }).press('Enter')
  await expect(other.getByRole('button', { name: '谁受理 · 文件' })).toContainText('约定甲国法院专属受理')
})

test('禁用 IndexedDB 时可以继续本次调查并看到保存限制', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value: undefined }) })
  await startInvestigation(page)
  await expect(page.getByText('本次可以继续调查', { exact: false })).toBeVisible()
  await expect(page.getByRole('banner').getByText('仅保留本次会话')).toBeVisible()
  await page.getByRole('link', { name: '接手这份案卷' }).click()
  await openPrologue(page)
  await expect(page.getByRole('heading', { name: '材料归栏' })).toBeVisible()
})

test('六章完整通关、三种重新签发的结局、馆藏及时间轴', async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  await startInvestigation(page)
  await unlockItaly(page)
  await page.getByRole('link', { name: /继续主线/ }).click()
  await openDesk(page, 'contract')
  for (let index = 0; index < 3; index++) await guideQuestion(page, index === 2)

  for (const chapter of laterChapters) {
    await page.getByRole('link', { name: /继续主线/ }).click()
    await page.getByRole('button', { name: '进入' + chapter.location }).click()
    let node: string | null = chapter.firstScene
    while (node) {
      const choice: { label: string; next: string | null } = chapter.dialogue.find((item) => item.id === node)!.choices[0]
      await page.getByRole('button', { name: choice.label }).click()
      node = choice.next
    }
    await page.getByRole('button', { name: '开始校勘' }).click()
    for (const [index, question] of chapter.questions.entries()) {
      await expect(page.getByRole('heading', { name: question.title })).toBeVisible()
      if (question.id === 'Q02-02') {
        await page.getByRole('button', { name: '请说明当地权力或居民权利何处受损' }).click()
        await page.getByRole('button', { name: '权利的跨地效果在乙地另行审查' }).click()
        await page.getByRole('button', { name: '核对案卷' }).click()
        await page.getByRole('button', { name: '继续校勘' }).click()
      } else if (question.id === 'Q04-02') {
        const first = page.getByRole('listitem').filter({ hasText: '上诉法院撤销裁判并拒绝驳回动议' })
        await first.getByRole('button', { name: '下移' }).click()
        await first.getByRole('button', { name: '下移' }).click()
        await page.getByRole('button', { name: '过失与赔偿额尚未裁判', exact: true }).first().click()
        await page.getByRole('button', { name: '已判定赔偿额', exact: true }).last().click()
        await page.getByRole('button', { name: '核对案卷' }).click()
        await expect(page.getByRole('heading', { name: '校勘说明' })).toBeVisible()
        await page.getByRole('button', { name: '继续校勘' }).click()
      } else if (question.id === 'Q05-01') {
        for (const [evidence, tag] of [
          ['页面能在甲国打开', '仅说明网页可见'], ['商家向甲国投放广告', '指向甲国市场的线索'],
          ['商家列出甲国配送选项', '指向甲国市场的线索'], ['争议订单使用了甲国配送服务', '争议交易与该活动的联系'],
        ]) {
          await page.getByRole('region', { name: evidence }).getByRole('button', { name: tag }).click()
        }
        await page.getByRole('button', { name: '核对案卷' }).click()
        await page.getByRole('button', { name: '继续校勘' }).click()
      } else {
        await guideQuestion(page, index === chapter.questions.length - 1)
      }
    }
  }

  await page.setViewportSize({ width: 390, height: 850 })
  await page.getByRole('link', { name: '前往最终签发桌' }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('radio', { name: '并列归档' }).check()
  await page.getByLabel('已核结论').selectOption('no-judgment')
  await page.getByLabel('假设卷待核条件').selectOption('third-party')
  await expect(page.getByRole('button', { name: '签发回执' })).toBeDisabled()
  await expect(page.getByText('任选一份反事实副本并核对。')).toBeVisible()
  await page.getByRole('radio', { name: '附条件开放' }).check()
  await page.getByRole('button', { name: '签发回执' }).click()
  await expect(page.getByRole('heading', { name: '留一联待核' })).toBeVisible()
  await expect(page.getByText('本轮附补件单：第三人取得财产权的条件。')).toBeVisible()
  await expectSaved(page)
  await page.reload()
  await expect(page.getByRole('heading', { name: '留一联待核' })).toBeVisible()

  await page.getByRole('button', { name: '回到签发前复核' }).click()
  await page.getByRole('radio', { name: '统一归档' }).check()
  await expect(page.getByRole('button', { name: '签发回执' })).toBeDisabled()
  await page.getByRole('checkbox', { name: '已阅读冲突摘要，确认统一归档' }).check()
  await page.getByRole('button', { name: '签发回执' }).click()
  await expect(page.getByRole('heading', { name: '整齐的闭架' })).toBeVisible()
  await expect(page.getByText('公开索引已退回')).toBeVisible()

  await page.getByRole('button', { name: '回到签发前复核' }).click()
  await page.getByRole('radio', { name: '复核有判决时的维修卷副本' }).check()
  await page.getByRole('button', { name: '判决流通审查的起点' }).click()
  await page.getByRole('button', { name: '保留原卷尚无判决' }).click()
  await page.getByRole('button', { name: '核对案卷' }).click()
  await expect(page.getByRole('heading', { name: '校勘说明' })).toBeVisible()
  await page.getByRole('radio', { name: '并列归档' }).check()
  await page.getByLabel('已核结论').selectOption('no-judgment')
  await page.getByLabel('假设卷待核条件').selectOption('domestic-adoption')
  await page.getByRole('button', { name: '签发回执' }).click()
  await expect(page.getByRole('heading', { name: '三联开架' })).toBeVisible()
  await expect(page.getByRole('list', { name: '三联回执的开放范围' }).getByRole('listitem')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(page.getByRole('listitem').filter({ hasText: '整齐的闭架' })).toBeVisible()
  await page.getByRole('link', { name: '成就', exact: true }).click()
  await expect(page.getByRole('heading', { name: '一处改变' }).locator('..').getByText('已取得', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: '时间轴', exact: true }).click()
  await expect(page.getByText('未来假设', { exact: true })).toBeVisible()
  await expect(page.getByText('2015 年 10 月 1 日', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: '馆藏', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Babcock v. Jackson' })).toBeVisible()
  await page.getByRole('link', { name: 'Babcock v. Jackson', exact: true }).click()
  await page.getByText('查看出处', { exact: true }).click()
  const court = page.getByRole('link', { name: /纽约州上诉法院，Babcock/ })
  await expect(court).toHaveAttribute('href', 'https://www.nycourts.gov/reporter/archives/babcock_jackson.htm')
  await page.context().route('https://www.nycourts.gov/reporter/archives/babcock_jackson.htm', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>法院出处</title>' }))
  const popupPromise = page.waitForEvent('popup')
  await court.click()
  await (await popupPromise).close()
  await page.getByRole('link', { name: '成就', exact: true }).click()
  await expect(page.getByRole('heading', { name: '主文校勘' }).locator('..').getByText('已取得', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: '馆藏', exact: true }).click()
  await page.getByRole('link', { name: '维修合同的三份文件' }).click()
  await expect(page.getByText('法院尚未作出判决。', { exact: false }).first()).toBeVisible()
  expect(errors).toEqual([])
})

test('第八阶段的原始 IndexedDB 存档迁移并恢复中世纪章', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: '开始调查' }).waitFor()
  const progress = {
    name: '旧调查员', runId: 'old-local-run', stage: 'dialogue', dialogueId: 'scribe', trail: ['window', 'scribe'],
    questionIndex: 0, drafts: {}, rewards: [],
  }
  await page.evaluate(async (legacy) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('pil-time-archive', 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('snapshots', 'readwrite')
      transaction.objectStore('snapshots').put({
        schemaVersion: 1, contentVersion: 'italy-1', savedAt: new Date().toISOString(), revision: 7, progress: legacy,
      }, 'current')
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
    db.close()
  }, progress)
  await page.reload()
  await page.getByRole('link', { name: '继续调查' }).click()
  await expect(page.getByRole('blockquote')).toContainText('三页都是为同一批羊毛')
  await page.getByRole('button', { name: '先问这笔交易在哪里订立' }).click()
  await expectSaved(page)
  await page.reload()
  await expect(page.getByRole('blockquote')).toContainText('契约在博洛尼亚写成')
})
