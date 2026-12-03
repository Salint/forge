import { expect, test } from '@playwright/test'

test.describe('Forge E2E', () => {
	test('creates workspace, manages Kanban board with drag-and-drop, edits rich ticket details in dialog, and exports JSON', async ({
		page,
	}) => {
		// Force fallback mode so test runs deterministically without native OS file picker popups
		await page.addInitScript(() => {
			Object.defineProperty(globalThis, 'showOpenFilePicker', {
				value: undefined,
				configurable: true,
			})
			Object.defineProperty(globalThis, 'showSaveFilePicker', {
				value: undefined,
				configurable: true,
			})
		})

		await page.goto('/')

		await expect(
			page.getByText(/Direct disk auto-save requires a Chromium browser/i),
		).toBeVisible()

		// Create workspace
		await page.getByLabel(/New workspace name/i).fill('E2E Workspace')
		await page.getByRole('button', { name: 'Create' }).click()

		// Create first project
		await expect(page.getByText('Create your first project')).toBeVisible()
		await page.getByPlaceholder('Project name…').fill('Forge App')
		await page.getByPlaceholder('Project name…').press('Enter')

		await expect(page.getByRole('button', { name: 'Column title: Todo' })).toBeVisible()
		await expect(page.getByRole('button', { name: 'Column title: In Progress' })).toBeVisible()
		await expect(page.getByRole('button', { name: 'Column title: Done' })).toBeVisible()

		// Add ticket in Todo column
		await page.getByRole('button', { name: 'Add ticket' }).first().click()
		await page.getByPlaceholder('Ticket title…').fill('Implement CI pipeline')
		await page.getByPlaceholder('Ticket title…').press('Enter')

		const ticketCard = page.locator('article', { hasText: 'Implement CI pipeline' })
		await expect(ticketCard).toBeVisible()

		// Drag ticket from Todo to In Progress
		const inProgressColumn = page
			.locator('section')
			.filter({ has: page.getByRole('button', { name: 'Column title: In Progress' }) })
		await ticketCard.dragTo(inProgressColumn)

		await expect(inProgressColumn.locator('article', { hasText: 'Implement CI pipeline' })).toBeVisible()

		// Open ticket details native <dialog>
		await inProgressColumn.getByText('Implement CI pipeline').click()
		const dialog = page.locator('dialog[open]')
		await expect(dialog).toBeVisible()

		// Set importance, due date, estimate, label
		await dialog.getByRole('button', { name: 'High' }).click()
		await dialog.getByRole('button', { name: 'Today' }).click()
		await dialog.getByRole('button', { name: '5', exact: true }).click()
		await dialog.getByPlaceholder('Add label…').fill('devops')
		await dialog.getByPlaceholder('Add label…').press('Enter')

		// Write Markdown description with checklist and toggle in Preview
		const mdEditor = dialog.getByPlaceholder(/Write specs/i)
		await mdEditor.fill('## Checklist\n- [ ] Add GitHub workflow')
		await dialog.getByRole('button', { name: 'Preview' }).click()
		const checkbox = dialog.getByRole('checkbox').first()
		await expect(checkbox).not.toBeChecked()
		await checkbox.click()
		await expect(checkbox).toBeChecked()

		// Add structured subtask
		await dialog.getByPlaceholder('Add a subtask…').fill('Verify coverage report')
		await dialog.getByPlaceholder('Add a subtask…').press('Enter')
		await expect(dialog.getByText('0 of 1 completed (0%)')).toBeVisible()

		// Add progress note
		await dialog.getByPlaceholder(/Add a progress note/i).fill('Started local verification')
		await dialog.getByRole('button', { name: 'Add note' }).click()
		await expect(dialog.getByText('Started local verification')).toBeVisible()

		// Close dialog with Escape
		await page.keyboard.press('Escape')
		await expect(dialog).toBeHidden()

		// Verify card metadata chips updated on board
		const updatedCard = inProgressColumn.locator('article', {
			hasText: 'Implement CI pipeline',
		})
		await expect(updatedCard.getByText('High')).toBeVisible()
		await expect(updatedCard.getByText('devops')).toBeVisible()
		await expect(updatedCard.getByText('5pt')).toBeVisible()
		await expect(updatedCard.getByText('0/1')).toBeVisible()

		// Export workspace JSON triggers valid .forge.json download
		const downloadPromise = page.waitForEvent('download')
		await page.getByRole('button', { name: /Export \.forge\.json/i }).click()
		const download = await downloadPromise
		expect(download.suggestedFilename()).toBe('e2e-workspace.forge.json')
	})

	test('imports a legacy v1 .forge.json workspace via file input', async ({ page }) => {
		await page.addInitScript(() => {
			Object.defineProperty(globalThis, 'showOpenFilePicker', {
				value: undefined,
				configurable: true,
			})
			Object.defineProperty(globalThis, 'showSaveFilePicker', {
				value: undefined,
				configurable: true,
			})
		})

		await page.goto('/')

		const legacyPayload = JSON.stringify({
			schemaVersion: 1,
			id: 'ws-legacy',
			name: 'Legacy Import',
			createdAt: '2026-01-01T00:00:00.000Z',
			updatedAt: '2026-01-01T00:00:00.000Z',
			projects: [
				{
					id: 'proj-1',
					name: 'Imported Project',
					createdAt: '2026-01-01T00:00:00.000Z',
					columns: [
						{
							id: 'col-1',
							title: 'Backlog',
							tickets: [
								{
									id: 't-1',
									title: 'Legacy title-only ticket',
									createdAt: '2026-01-01T00:00:00.000Z',
								},
							],
						},
					],
				},
			],
		})

		const fileInput = page.locator('input[type="file"]')
		await fileInput.setInputFiles({
			name: 'legacy.forge.json',
			mimeType: 'application/json',
			buffer: Buffer.from(legacyPayload, 'utf8'),
		})

		await expect(page.getByText('legacy.forge.json')).toBeVisible()
		await expect(page.getByText('Legacy title-only ticket')).toBeVisible()
	})
})
