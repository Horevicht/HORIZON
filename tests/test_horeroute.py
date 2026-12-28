import importlib.util
import json
import pathlib
import unittest


ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'src' / 'HoreRoute-Slots.py'
SPEC = importlib.util.spec_from_file_location('horeroute_slots', SOURCE)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def tool(index):
    return {
        'name': f'tool_{index}',
        'description': f'Ferramenta de teste {index} para uma ação específica.',
        'input_schema': {'type': 'object', 'properties': {'value': {'type': 'string'}}},
    }


class HoreRouteTests(unittest.TestCase):
    def make_request(self, model, query='o sapo não...', turns=0, tool_count=35):
        messages = []
        for index in range(turns):
            messages.extend([
                {'role': 'user', 'content': f'pergunta antiga {index} ' + ('x' * 1200)},
                {'role': 'assistant', 'content': f'resposta antiga {index} ' + ('y' * 1200)},
            ])
        messages.append({'role': 'user', 'content': query})
        return {
            'model': model,
            'system': 'INSTRUÇÕES ' + ('s' * 151_000),
            'messages': messages,
            'tools': [tool(index) for index in range(tool_count)],
        }

    def transform(self, request):
        model, route, label, encoded = MODULE.mapped_body(json.dumps(request))
        return model, route, label, json.loads(encoded)

    def test_greeting_drops_tool_schemas_and_preserves_current_request(self):
        model, route, label, body = self.transform(self.make_request(MODULE.LOCAL, 'o sapo não...'))
        self.assertEqual((model, route, label), (MODULE.LOCAL, MODULE.OLLAMA_MODEL, MODULE.LOCAL_LABEL))
        self.assertEqual(body['messages'][-1]['content'], 'o sapo não...')
        self.assertNotIn('tools', body)
        self.assertLessEqual(len(json.dumps(body, ensure_ascii=False)), MODULE.LOCAL_TOTAL_BUDGET)

    def test_action_keeps_only_a_small_tool_subset(self):
        _, route, _, body = self.transform(self.make_request('claude-opus-5-6', 'abra o arquivo e envie por email'))
        self.assertEqual(route, 'auto:amd')
        self.assertLessEqual(len(body.get('tools', [])), MODULE.REMOTE_TOOL_LIMIT)
        self.assertEqual(body['messages'][-1]['content'], 'abra o arquivo e envie por email')

    def test_long_history_keeps_recent_turns_and_bounded_payload(self):
        request = self.make_request('claude-sonnet-4-6', 'continue a tarefa atual', turns=60, tool_count=0)
        _, route, _, body = self.transform(request)
        self.assertEqual(route, 'auto:nvidia')
        self.assertEqual(body['messages'][-1]['content'], 'continue a tarefa atual')
        self.assertLessEqual(len(json.dumps(body, ensure_ascii=False)), MODULE.REMOTE_TOTAL_BUDGET)
        self.assertLessEqual(len(body['messages']), MODULE.LOCAL_RECENT_MESSAGES + 1)

    def test_all_public_remote_aliases_map_to_freellm_routes(self):
        expected = {
            'claude-opus-5-6': 'auto:amd',
            'claude-sonnet-4-6': 'auto:nvidia',
            'claude-haiku-5-5': 'auto',
        }
        for model, route in expected.items():
            _, actual_route, _, _ = self.transform(self.make_request(model, 'Olá'))
            self.assertEqual(actual_route, route)


if __name__ == '__main__':
    unittest.main()
