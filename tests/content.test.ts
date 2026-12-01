import { expect, test } from 'vitest'
import { chapter, chapters, counterfactuals, library, timeline, validateContent } from '../src/content/model'

test('CH01 content references and the three archived questions are valid', () => {
  expect(() => validateContent()).not.toThrow()
  expect(chapter.id).toBe('CH01')
  expect(chapter.caseId).toBe(library.case.id)
  expect(chapter.questions.map((question) => question.id)).toEqual(['Q01-01', 'Q01-02', 'Q01-03'])
})

test('all approved chapters, eight cases, eighteen core knowledge cards and finale routes are linked', () => {
  expect(chapters.map(({ id }) => id)).toEqual(['CH00', 'CH01', 'CH02', 'CH03', 'CH04', 'CH05'])
  expect(library.cases.map(({ id }) => id)).toEqual(['C00A', 'C01A', 'C02A', 'C03A', 'C04A', 'C04B', 'C05A', 'C05B'])
  expect(library.knowledge.filter(({ id }) => id.startsWith('K'))).toHaveLength(18)
  expect(chapters.flatMap(({ questions }) => questions)).toHaveLength(21)
  expect(counterfactuals).toHaveLength(2)
  expect(timeline.some(({ kind }) => kind === '未来假设')).toBe(true)
})
