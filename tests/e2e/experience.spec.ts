import { expect, type Page } from '@playwright/test'
import { test } from './preview'

async function enterFirstScene(page: Page) {
  await page.getByRole('link', { name: '开始调查' }).click()
  await page.getByRole('button', { name: '领取通行证' }).click()
  await page.getByRole('link', { name: '接手这份案卷' }).click()
  await page.getByRole('button', { name: '进入阅档室' }).click()
}

test('对白可立即展开，设置支持键盘操作、刷新恢复和系统低动态', async ({ page }) => {
  await page.addInitScript(() => {
    // Freeze the optional reveal so this test always exercises the skip control.
    window.requestAnimationFrame = () => 0
  })
  await page.goto('/')
  await enterFirstScene(page)
  await page.getByRole('button', { name: '立即显示全文' }).press('Enter')
  await expect(page.getByRole('button', { name: '全文已显示' })).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByRole('blockquote')).toContainText('请给我看判决是哪一页')

  const settings = page.getByRole('button', { name: '设置', exact: true })
  await settings.press('Enter')
  const dialog = page.getByRole('dialog', { name: '体验设置' })
  await expect(dialog.getByRole('checkbox', { name: /^音效/ })).not.toBeChecked()
  await dialog.getByRole('checkbox', { name: /^减少动画/ }).check()
  await dialog.getByRole('checkbox', { name: /^对话即时显示/ }).check()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(settings).toBeFocused()
  await expect(page.locator('html')).toHaveAttribute('data-reduce-motion', 'true')
  await expect(page.getByRole('button', { name: '立即显示全文' })).toHaveCount(0)

  await expect(page.getByRole('banner').getByText('调查已保存')).toBeVisible()
  await page.reload()
  await settings.click()
  await expect(dialog.getByRole('checkbox', { name: /^减少动画/ })).toBeChecked()
  await expect(dialog.getByRole('checkbox', { name: /^对话即时显示/ })).toBeChecked()
  await dialog.getByRole('checkbox', { name: /^减少动画/ }).uncheck()
  await dialog.getByRole('checkbox', { name: /^对话即时显示/ }).uncheck()
  await page.getByRole('button', { name: '完成', exact: true }).click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('html')).toHaveAttribute('data-reduce-motion', 'true')
  await expect(page.getByRole('button', { name: '立即显示全文' })).toHaveCount(0)
})

test('音效默认关闭，主动开启后播放短音，关闭后选择对白保持静音', async ({ page }) => {
  await page.addInitScript(() => {
    if (typeof window.AudioContext !== 'function') return
    sessionStorage.setItem('qa-audio-count', '0')
    const create = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      sessionStorage.setItem('qa-audio-count', String(Number(sessionStorage.getItem('qa-audio-count')) + 1))
      return create.call(this)
    }
  })
  const count = () => page.evaluate(() => Number(sessionStorage.getItem('qa-audio-count')))
  await page.goto('/')
  const audioAvailable = await page.evaluate(() => typeof window.AudioContext === 'function')
  test.skip(!audioAvailable, '当前测试引擎没有 Web Audio，独立验证静音体验')
  await enterFirstScene(page)
  expect(await count()).toBe(0)
  await page.getByRole('button', { name: '设置', exact: true }).click()
  const sound = page.getByRole('checkbox', { name: /^音效/ })
  await sound.check()
  expect(await count()).toBe(1)
  await page.getByRole('button', { name: '完成', exact: true }).click()
  await page.getByRole('button', { name: '翻看维修卷目录' }).click()
  expect(await count()).toBe(2)
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await sound.uncheck()
  await page.getByRole('button', { name: '完成', exact: true }).click()
  await page.getByRole('button', { name: '核对预览的权限' }).click()
  expect(await count()).toBe(2)
})

test('音频接口缺失时设置说明原因，仍可进行对话', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', { configurable: true, value: undefined })
    localStorage.setItem('pil-experience-1', JSON.stringify({ sound: true }))
  })
  await page.goto('/')
  await enterFirstScene(page)
  await page.getByRole('button', { name: '设置', exact: true }).click()
  const sound = page.getByRole('checkbox', { name: /^音效/ })
  await expect(sound).toBeDisabled()
  await expect(sound).not.toBeChecked()
  await expect(page.getByText('当前浏览器无法播放短音。')).toBeVisible()
  await page.getByRole('button', { name: '完成', exact: true }).click()
  await page.getByRole('button', { name: '翻看维修卷目录' }).click()
  await expect(page.getByRole('button', { name: '核对预览的权限' })).toBeVisible()
})

test('新手可查看三步指引、撤回材料，并在 320px 访问核对与待复核栏', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto('/')
  await enterFirstScene(page)
  await page.getByRole('button', { name: '翻看维修卷目录' }).click()
  await page.getByRole('button', { name: '核对预览的权限' }).click()
  await page.getByRole('button', { name: '打开维修案与历史旁证' }).click()
  await page.getByRole('button', { name: '开始校勘' }).click()
  await page.getByText('第一次校勘', { exact: true }).click()
  await expect(page.getByText('放错时可撤回上一步', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: '合同选择乙国法' }).click()
  const slot = page.getByRole('button', { name: '谁受理 · 文件' })
  await slot.click()
  await expect(slot).toContainText('合同选择乙国法')
  await page.getByRole('button', { name: '撤回上一步' }).click()
  await expect(slot).toContainText('放入材料')
  await page.getByRole('button', { name: '合同选择乙国法' }).click()
  await slot.click()
  await page.getByRole('button', { name: '跳到核对区' }).click()
  await expect(page.locator('#worksheet-actions')).toBeFocused()
  await page.getByRole('button', { name: '核对案卷' }).click()
  await page.getByRole('button', { name: '跳到待复核项' }).click()
  await expect(slot).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
