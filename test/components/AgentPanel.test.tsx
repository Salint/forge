import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AgentPanel } from '../../src/components/AgentPanel'

function renderPanel(overrides: Partial<React.ComponentProps<typeof AgentPanel>> = {}) {
	const props: React.ComponentProps<typeof AgentPanel> = {
		baseUrl: 'http://localhost:11434',
		onChangeBaseUrl: vi.fn(),
		model: 'qwen2.5:7b',
		onChangeModel: vi.fn(),
		availableModels: ['llama3.2', 'qwen2.5:7b'],
		isLoadingModels: false,
		modelsError: null,
		isCorsError: false,
		onRefreshModels: vi.fn(),
		messages: [],
		isRunning: false,
		pendingApproval: null,
		error: null,
		onSendMessage: vi.fn(),
		onStop: vi.fn(),
		onClearChat: vi.fn(),
		onApprovePendingTool: vi.fn(),
		onDenyPendingTool: vi.fn(),
		onClose: vi.fn(),
		...overrides,
	}
	return { ...render(<AgentPanel {...props} />), props }
}

describe('AgentPanel', () => {
	it('renders model selector, custom model input, endpoint settings, and starter prompts', async () => {
		const user = userEvent.setup()
		const { props } = renderPanel()

		expect(screen.getByLabelText('Installed Ollama models')).toHaveValue('qwen2.5:7b')
		expect(screen.getByLabelText('Ollama model name')).toHaveValue('qwen2.5:7b')

		await user.selectOptions(screen.getByLabelText('Installed Ollama models'), 'llama3.2')
		expect(props.onChangeModel).toHaveBeenCalledWith('llama3.2')

		await user.click(screen.getByRole('button', { name: 'Ollama connection settings' }))
		expect(screen.getByLabelText('Ollama endpoint URL')).toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: /Summarize the current workspace/i }))
		expect(props.onSendMessage).toHaveBeenCalledWith(
			'Summarize the current workspace and open tickets.',
		)
	})

	it('renders tool call records, CORS hints, destructive approval controls, and stop button', async () => {
		const user = userEvent.setup()
		const { props } = renderPanel({
			isCorsError: true,
			error: 'Could not connect to Ollama at http://localhost:11434.',
			isRunning: true,
			messages: [
				{ id: 'm1', role: 'user', content: 'Clean up old bug' },
				{
					id: 'm2',
					role: 'assistant',
					content: 'Checked **Todo**.',
					toolCalls: [
						{
							id: 'tc1',
							name: 'delete_ticket',
							args: { ticketId: 't-1' },
							status: 'pending',
						},
					],
				},
			],
			pendingApproval: {
				id: 'tc1',
				toolName: 'delete_ticket',
				args: { ticketId: 't-1' },
				description: 'Delete ticket "Old bug"',
			},
		})

		expect(screen.getByRole('alert')).toHaveTextContent(/OLLAMA_ORIGINS/)
		expect(screen.getByText('delete_ticket')).toBeInTheDocument()
		expect(screen.getByText('Approval needed')).toBeInTheDocument()
		expect(screen.getByText('Delete ticket "Old bug"')).toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: 'Approve' }))
		expect(props.onApprovePendingTool).toHaveBeenCalled()

		await user.click(screen.getByRole('button', { name: 'Deny' }))
		expect(props.onDenyPendingTool).toHaveBeenCalled()

		await user.click(screen.getByRole('button', { name: 'Stop generation' }))
		expect(props.onStop).toHaveBeenCalled()
	})

	it('displays live thinking traces while streaming and toggles collapsed thinking blocks', async () => {
		const user = userEvent.setup()
		const { rerender, props } = renderPanel({
			isRunning: true,
			messages: [
				{
					id: 'm1',
					role: 'assistant',
					content: '',
					thinking: 'Inspecting project columns first...',
				},
			],
		})

		// Live thinking expands automatically while waiting for final content
		expect(screen.getByText('Thinking…')).toBeInTheDocument()
		expect(screen.getByText('Inspecting project columns first...')).toBeInTheDocument()

		rerender(
			<AgentPanel
				{...props}
				isRunning={false}
				messages={[
					{
						id: 'm1',
						role: 'assistant',
						thinking: 'Inspecting project columns first...',
						content: 'Here is the summary.',
					},
				]}
			/>,
		)

		// Once final answer renders, thinking collapses until expanded
		expect(screen.getByText('Here is the summary.')).toBeInTheDocument()
		expect(screen.queryByText('Inspecting project columns first...')).not.toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: /Thought process/i }))
		expect(screen.getByText('Inspecting project columns first...')).toBeInTheDocument()
	})
})
