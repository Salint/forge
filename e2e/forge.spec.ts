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

		const fileInput = page.locator('input[type="file"][accept*="json"]')
		await fileInput.setInputFiles({
			name: 'legacy.forge.json',
			mimeType: 'application/json',
			buffer: Buffer.from(legacyPayload, 'utf8'),
		})

		await expect(page.getByText('legacy.forge.json')).toBeVisible()
		await expect(page.getByText('Legacy title-only ticket')).toBeVisible()
	})

	test('persists IndexedDB workspace across browser reload', async ({ page }) => {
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

		await page.getByRole('button', { name: /Browser \(IndexedDB\)/i }).click()
		await page.getByLabel(/New workspace name/i).fill('IndexedDB Space')
		await page.getByRole('button', { name: 'Create' }).click()

		await expect(page.locator('aside').getByText('Browser (IndexedDB)')).toBeVisible()
		await page.getByPlaceholder('Project name…').fill('Local Board')
		await page.getByPlaceholder('Project name…').press('Enter')

		await page.getByRole('button', { name: 'Add ticket' }).first().click()
		await page.getByPlaceholder('Ticket title…').fill('Survives reload')
		await page.getByPlaceholder('Ticket title…').press('Enter')

		// Wait for debounced auto-save to complete
		await expect(page.getByText('Saved', { exact: true })).toBeVisible()

		await page.reload()
		await expect(page.getByText('Survives reload')).toBeVisible()
		await expect(page.locator('aside').getByText('Browser (IndexedDB)')).toBeVisible()
	})

	test('runs client-side Ollama AI agent with tool calling and destructive confirmation', async ({
		page,
	}) => {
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

		let chatStep = 0
		await page.route('http://localhost:11434/api/tags', async (route) => {
			await route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({ models: [{ name: 'qwen2.5:7b' }, { name: 'llama3.2' }] }),
			})
		})

		await page.route('http://localhost:11434/api/chat', async (route) => {
			chatStep += 1
			if (chatStep === 1) {
				await route.fulfill({
					status: 200,
					contentType: 'application/x-ndjson',
					body: `${JSON.stringify({
						message: {
							role: 'assistant',
							content: '',
							tool_calls: [
								{
									function: {
										name: 'create_ticket',
										arguments: {
											title: 'Ollama Generated Ticket',
											column: 'Todo',
											importance: 'high',
										},
									},
								},
							],
						},
					})}\n`,
				})
				return
			}
			if (chatStep === 2) {
				await route.fulfill({
					status: 200,
					contentType: 'application/x-ndjson',
					body: `${JSON.stringify({
						message: {
							role: 'assistant',
							content: 'Created Ollama Generated Ticket in Todo.',
						},
					})}\n`,
				})
				return
			}
			if (chatStep === 3) {
				await route.fulfill({
					status: 200,
					contentType: 'application/x-ndjson',
					body: `${JSON.stringify({
						message: {
							role: 'assistant',
							content: '',
							tool_calls: [
								{
									function: {
										name: 'list_tickets',
										arguments: {},
									},
								},
							],
						},
					})}\n`,
				})
				return
			}
			if (chatStep === 4) {
				const body = route.request().postDataJSON() as {
					messages: Array<{ role: string; content: string }>
				}
				const lastToolMsg = body.messages.at(-1)
				const parsed = JSON.parse(lastToolMsg?.content ?? '{}') as {
					tickets?: Array<{ id: string }>
				}
				const ticketId = parsed.tickets?.[0]?.id ?? ''
				await route.fulfill({
					status: 200,
					contentType: 'application/x-ndjson',
					body: `${JSON.stringify({
						message: {
							role: 'assistant',
							content: '',
							tool_calls: [
								{
									function: {
										name: 'delete_ticket',
										arguments: { ticketId },
									},
								},
							],
						},
					})}\n`,
				})
				return
			}
			await route.fulfill({
				status: 200,
				contentType: 'application/x-ndjson',
				body: `${JSON.stringify({
					message: {
						role: 'assistant',
						content: 'Deleted Ollama Generated Ticket after confirmation.',
					},
				})}\n`,
			})
		})

		await page.goto('/')
		await page.getByLabel(/New workspace name/i).fill('Ollama Workspace')
		await page.getByRole('button', { name: 'Create' }).click()
		await page.getByPlaceholder('Project name…').fill('AI Project')
		await page.getByPlaceholder('Project name…').press('Enter')

		// Open AI Agent panel and specify custom model
		await page.getByRole('button', { name: 'Agent' }).click()
		const agentAside = page.getByRole('complementary', { name: 'AI Agent' })
		await expect(agentAside).toBeVisible()
		await expect(agentAside.getByLabel('Installed Ollama models')).toHaveValue('llama3.2')

		await agentAside.getByLabel('Ollama model name').fill('mistral-nemo:latest')
		await agentAside.getByLabel('Message to AI agent').fill('Add a high priority ticket')
		await agentAside.getByRole('button', { name: 'Send message' }).click()

		await expect(page.locator('main').getByText('Ollama Generated Ticket')).toBeVisible()
		await expect(
			agentAside.getByText('Created Ollama Generated Ticket in Todo.'),
		).toBeVisible()

		// Ask to delete and confirm via Approve button
		await agentAside.getByLabel('Message to AI agent').fill('Delete that ticket now')
		await agentAside.getByRole('button', { name: 'Send message' }).click()

		await expect(agentAside.getByText('Confirm destructive action')).toBeVisible()
		await expect(
			agentAside.getByText('Delete ticket "Ollama Generated Ticket" from "Todo"'),
		).toBeVisible()
		await agentAside.getByRole('button', { name: 'Approve' }).click()

		await expect(page.locator('main').getByText('Ollama Generated Ticket')).toHaveCount(0)
		await expect(
			agentAside.getByText('Deleted Ollama Generated Ticket after confirmation.'),
		).toBeVisible()
	})
})
