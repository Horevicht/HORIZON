#!/usr/bin/env python3
# HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
# código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
# Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
"""HoreLLM: rewrite pt-BR help/hint strings into human language.

Applies the HORELLM_PT map to client/src/i18n/locales/pt-BR.json, preserving
JSON formatting (indent 2, trailing newline) and untranslated structure.
Keys missing from the map keep their current value; unknown keys error out.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCALE = ROOT / "client" / "src" / "i18n" / "locales" / "pt-BR.json"

# section.key -> human-language pt-BR text (differential core of HoreLLM)
HORELLM_PT: dict[str, str] = {
    # ── strategies ──────────────────────────────────────────────────────────
    "strategies.guardrailsTooltip":
        "Segurança automática: quando um modelo está perto de esgotar a cota "
        "gratuita, o sistema reduz a chance de usá-lo antes de você esbarrar "
        "no limite. Valor abaixo de 1,0 = este modelo está sendo evitado por "
        "cautela. Você não precisa mexer nisso.",
    "strategies.scoreTooltip":
        "A nota de cada modelo vai de 0 a 100. Quanto maior, mais o sistema "
        "o escolhe. A nota mistura velocidade, confiabilidade e inteligência "
        "(conforme a estratégia escolhida) e cai quando a cota está acabando.",
    "strategies.exploreHint":
        "Modelos novos, ainda sem histórico, ganham 10% de chance de responder "
        "a primeira vez para o sistema aprender se funcionam. Custo: uma em "
        "cada dez requisições pode cair num modelo ainda não testado. "
        "Recomendado deixar ligado: seu pedido real é sempre enviado.",
    "strategies.keySelectionHint":
        "Se você tem várias chaves do mesmo provedor, o sistema decide por "
        "qual começar. Automático: funciona bem para a maioria. Menor "
        "restante: gasta primeiro a chave que sobrou mais cota. Rodízio: "
        "alterna uma por uma. Na dúvida, deixe no Automático.",
    "strategies.cooldownCeilingHint":
        "Quando um provedor falha (limite de taxa), o sistema pausa aquele "
        "par de chave+modelo por um tempo para não insistir. Este controle "
        "limita o máximo dessa pausa. A escada padrão sobe 2 min → 10 min → "
        "1 h → 24 h; erros de crédito ou de nível sempre pausam por 1 dia.",
    "strategies.maxConcurrencyPerKeyHint":
        "Quantas conversas simultâneas uma chave pode atender. Se encher, "
        "outro modelo gratuito assume; se todos estiverem cheios, a requisição "
        "espera até 30 segundos. Só reduza se o provedor bloquear você por "
        "excesso de uso.",
    "strategies.peakAdjustHint":
        "Desligado por padrão. Nos horários de pico (tarde/noite), os "
        "servidores gratuitos ficam mais cheios — o sistema passa a priorizar "
        "confiabilidade em vez de velocidade. As estratégias Fastest e "
        "Most reliable não são afetadas.",
    "strategies.minReliabilityFloorHint":
        "Se um modelo falhar demais, ele sai da rota. Este valor define o "
        "piso: 0,8 = sai se a taxa de sucesso cair abaixo de 80%. Deixe vazio "
        "para nunca expulsar ninguém. Modelos novos, sem histórico, nunca são "
        "expulsos.",
    "strategies.providerMomentAttributionHint":
        "Ligado, falhas de limite de taxa e instabilidade do provedor (erros "
        "429/5xx, timeouts, conexões cortadas) não penalizam a nota de "
        "confiabilidade do modelo — a culpa é atribuída ao provedor. "
        "Desligado (padrão), toda falha conta contra o modelo. Ative se você "
        "vê modelos bons sendo punidos por instabilidade passageira.",
    "strategies.decisionBlurb":
        "Um modelo 'juiz' lê sua requisição e escolhe a melhor estratégia "
        "(inteligente, rápida, equilibrada ou confiável) para ela. Se ele não "
        "tiver certeza, a requisição segue como Equilibrada. Precisa de uma "
        "chave gratuita do Cloudflare ou OpenRouter.",
    "strategies.decisionSettingsHelp":
        "Para cada requisição, um modelo de decisão escolhe a estratégia que "
        "combina melhor. Se você travou um modelo específico, essa escolha "
        "é sempre respeitada e não passa pelo juiz.",
    "strategies.decisionNotReady":
        "Nenhum modelo de decisão está pronto, então todas as requisições "
        "seguem como Equilibrada. Adicione uma chave do Cloudflare ou "
        "OpenRouter para ativar.",
    "strategies.decisionModelAuto":
        "Automático (o primeiro disponível)",
    "strategies.decisionMinConfidenceHelp":
        "Se o juiz ficar abaixo desta confiança, a requisição vai como "
        "Equilibrada (a opção mais segura).",
    "strategies.decisionSetupHelp":
        "O roteamento de decisão pergunta a um modelo gratuito qual "
        "estratégia combina com cada requisição. Precisa de uma chave de um "
        "desses provedores; os dois têm camada gratuita, sem cartão.",
    "strategies.decisionNoModels":
        "Nenhum modelo de decisão está ligado. Ligue um em Modelos → Decisão.",
    "strategies.description":
        "Escolha como o sistema decide qual modelo gratuito responde cada "
        "pergunta. Não existe resposta certa: depende de você priorizar "
        "velocidade, qualidade ou estabilidade. No modo Manual você arrasta "
        "para definir a ordem; os outros estratégias pontuam ao vivo.",
    "strategies.explore":
        "Testar modelos novos automaticamente",

    # ── models ──────────────────────────────────────────────────────────────
    "models.sizeLabelHint":
        "Define o nível de inteligência do modelo (Fronteira/Grande/Médio/"
        "Pequeno). Um nível maior sempre vence neste critério — mas é só um "
        "dos três critérios; um modelo rápido e confiável ainda pode ser "
        "escolhido no lugar.",
    "models.limitRpmHint":
        "Máximo de pedidos por minuto para este modelo. Deixe vazio para usar "
        "o limite do provedor. Só preencha se o provedor bloquear você com "
        "frequência.",
    "models.limitRpdHint":
        "Máximo de pedidos por dia para este modelo. Deixe vazio para usar o "
        "limite do provedor.",
    "models.limitTpmHint":
        "Máximo de tokens por minuto. Deixe vazio para sem limite próprio.",
    "models.limitTpdHint":
        "Máximo de tokens por dia. Deixe vazio para sem limite próprio.",
    "models.aliasMergeHint":
        "Requisições para o modelo unificado também são atendidas pelos "
        "aliases de provedores personalizados listados aqui (ex.: "
        "custom:meu-alias).",
    "models.splitOutHint":
        "Separa este modelo do provedor em uma entrada própria, em vez de "
        "mesclá-lo ao modelo unificado. Útil se você quer travar um "
        "provedor específico.",
    "models.splitUndoHint":
        "Esta cópia fica separada do modelo unificado. Clique para mesclar de "
        "volta e voltar a alternar entre todos os provedores.",
    "models.egressHint":
        "Só o modelo deste provedor usa esta rota de saída. As verificações "
        "de saúde e as novas tentativas também usam.",
    "models.rankHint":
        "Classificação no catálogo — 1 é o melhor.",
    "models.toolsTitle":
        "Aceita chamadas de ferramentas estruturadas — necessário para "
        "agentes de código e automações.",
    "models.rateTitle":
        "Limitado por taxa — sem orçamento mensal fixo de tokens.",
    "models.usedScopeHint":
        "Pedidos de chat desde o início deste mês, só em modelos com cota "
        "mensal publicada. Todos os modelos juntos usaram {total}. O tráfego "
        "que você envia a um provedor fora do HoreLLM não é contado.",
    "models.rateLimitUsageTitle":
        "Uso de limite por janela de tempo (usado/limite) do provedor com "
        "mais folga.",

    # ── keys ────────────────────────────────────────────────────────────────
    "keys.ollamaModeHint":
        "O modo 'aberto em loopback' nunca aceita tráfego de rede sem "
        "autenticação — só conexões do próprio computador.",
    "keys.mcpServerHint":
        "Expõe o endpoint /mcp para que agentes (Claude Code, Codex) se "
        "configurem sozinhos. Instalações novas começam desligado.",
    "keys.anthropicRefuseHint":
        "Quando a família acima estiver em Automático, devolve um erro em vez "
        "de responder com outro modelo. Ative se você quer garantir que o "
        "modelo pedido é exatamente o que responde.",
    "keys.groupHandleHint":
        "Adicione #{handle} depois do id do modelo para rotear só para este "
        "grupo, ex.: custom:modelo#{handle}.",
    "keys.customSearchHint":
        "Endpoints de busca precisam aceitar POST em <URL-base>/search no "
        "formato do Tavily e devolver uma lista de resultados.",
    "keys.customDecisionHint":
        "Endpoints de decisão precisam aceitar POST em <URL-base>/decide e "
        "responder com uma das opções da pergunta.",
    "keys.noAutoCheckHint":
        "Este provedor não permite testar a chave automaticamente. Ela fica "
        "saudável depois de atender a primeira requisição real.",
    "keys.noAutoCheckQuotaHint":
        "Este provedor não consegue testar a chave sem gastar cota, então ela "
        "fica sem verificação até atender a primeira requisição. Nada está "
        "errado com a chave.",
    "keys.noModelsYetHint":
        "Seu catálogo ainda não tem modelos deste provedor, então não há nada "
        "para ele servir.",
    "keys.modelSupportsToolsHint":
        "Ative se este modelo sabe executar chamadas de função/ferramentas.",
    "keys.modelSupportsVisionHint":
        "Ative se este modelo aceita imagens na entrada.",
    "keys.outlookHint":
        "As taxas contam só requisições bem-sucedidas por esta instância, não "
        "o uso em outros lugares. As previsões precisam de saldos recentes do "
        "provedor. Avisos aparecem abaixo de 20% restante ou quando a cota "
        "pode acabar em até duas horas.",
    "keys.outlookNotReportedHint":
        "O provedor não informou um saldo e limite utilizáveis. O uso local "
        "é mostrado; a cota restante fica indisponível.",
    "keys.outlookMissingResetHint":
        "O provedor não informou um horário de reinício válido. A cota "
        "restante não sustenta uma previsão de esgotamento.",
    "keys.outlookConfidenceHint":
        "Este saldo não é confiável o suficiente para uma previsão de "
        "esgotamento.",
    "keys.outlookStaleHint":
        "Este saldo é antigo ou a janela expirou. É preciso uma leitura "
        "nova do provedor.",
    "keys.relayHeadersHint":
        "O relay lê o destino e a própria credencial de",
    "keys.keyProxyHint":
        "Deixe vazio para manter a configuração atual. Requisições feitas com "
        "esta chave usam este proxy em vez do global; endereços locais e de "
        "LAN continuam conectando diretamente.",
    "keys.addCustomDescription":
        "Aponte modelos de chat, embedding, imagem ou áudio para qualquer "
        "endpoint compatível com OpenAI. A chave de API é opcional para "
        "servidores locais.",
    "keys.capEditHint":
        "Os tetos reiniciam no dia 1, 00:00 UTC. Deixe vazio para ilimitado.",
    "keys.groupLabelHint":
        "Opcional: endpoints no mesmo grupo são listados juntos, e uma "
        "requisição pode permanecer dentro do grupo com custom:modelo#grupo. "
        "Deixe vazio para o grupo padrão Custom.",
    "keys.spacesTokenHint":
        "Opcional: o Space do editor escolhido recebe seu token. Use um "
        "token dedicado só para inferência de uma conta pessoal gratuita, ou "
        "deixe vazio para uso anônimo.",

    # ── settings ────────────────────────────────────────────────────────────
    "settings.compressionHelp":
        "Reescreve cada requisição antes de enviá-la ao provedor, para gastar "
        "menos tokens. Código, erros, caminhos de arquivo e números são "
        "protegidos; qualquer reescrita que os danifique é descartada.",
    "settings.compressionModeHelp":
        "Off envia as requisições intactas. Lossless só remove texto "
        "duplicado e desperdiçado. Standard também encurta saídas de "
        "ferramentas. Aggressive resume ainda turnos antigos.",
    "settings.compressionEnginesHelp":
        "Cada motor é um passo de reescrita. O modo decide quais motores "
        "rodam; desligar um aqui o mantém fora de todos os modos.",
    "settings.engineDedupHelp":
        "Substitui um bloco de texto que já apareceu antes na conversa por "
        "uma referência curta a ele.",
    "settings.engineLiteHelp":
        "Apara espaços à direita, colapsa linhas em branco repetidas e remove "
        "mensagens de sistema duplicadas.",
    "settings.engineReadLifecycleHelp":
        "Substitui uma leitura antiga de arquivo por uma nota quando o mesmo "
        "arquivo é lido ou editado de novo.",
    "settings.engineToolfilterHelp":
        "Encurta saídas de comando e ferramenta (builds, testes, instalações). "
        "Linhas de erro e stack-trace sempre sobrevivem.",
    "settings.engineJsoncompactHelp":
        "Recompila longos arrays JSON que compartilham os mesmos campos numa "
        "tabela compacta. É reversível, então nada se perde.",
    "settings.engineRelevanceHelp":
        "Remove as frases menos relacionadas à última mensagem quando uma "
        "mensagem excede seu orçamento de tamanho.",
    "settings.engineAgingHelp":
        "Resume turnos além dos mais recentes em um resumo curto que preserva "
        "caminhos, erros e decisões.",
    "settings.engineHardBudgetHelp":
        "Remove as linhas menos valiosas até a requisição caber no alvo de "
        "tokens.",
    "settings.compressionAutoTriggerHelp":
        "Requisições estimadas acima de tantos tokens mudam para Aggressive "
        "automaticamente. Deixe vazio para desativar.",
    "settings.compressionPrefixFreezeHelp":
        "Deixa um prompt de sistema intacto depois que o mesmo texto é visto "
        "três vezes, para o cache de prompts do provedor continuar "
        "funcionando.",
    "settings.compressionTrustProjectFiltersHelp":
        "Também carrega filtros de saída de ferramenta do diretório de "
        "trabalho. Desligado por padrão, porque um repositório poderia usá-lo "
        "para esconder saída do modelo.",
    "settings.injectSystemDateHelp":
        "Antepõe a data UTC de hoje (YYYY-MM-DD) ao prompt de sistema para o "
        "modelo buscar informações atuais na web. Ignorado se quem chama já "
        "incluiu uma data.",
    "settings.readyOnlyModelsHelp":
        "Apps que carregam a lista de modelos (como Open WebUI) veem só "
        "modelos que podem atender uma requisição agora. Um modelo reaparece "
        "assim que puder.",
    "settings.providerModelsHelp":
        "Apps que carregam a lista de modelos também veem nomes como "
        "groq:llama-3.3-70b. Escolha um para usar só aquele provedor. Os "
        "nomes normais continuam na lista.",
    "settings.keepPartialAnswersHelp":
        "Se um provedor falhar no meio de uma resposta de chat em streaming, "
        "termine com o texto até então, em vez de erro. Só para "
        "/v1/chat/completions.",
    "settings.startAtLoginHelp":
        "Inicia o HoreLLM automaticamente quando você entra no computador.",
    "settings.updateReadyHint":
        "Baixado. O HoreLLM faz backup dos seus dados, reinicia e abre a "
        "nova versão.",

    # ── fusion ──────────────────────────────────────────────────────────────
    "fusion.description":
        "Um painel de modelos responde em paralelo e um juiz sintetiza uma "
        "única resposta mais forte. Use chamando a API com model \"fusion\".",
    "fusion.panelSourceHelp":
        "De onde vêm os modelos do painel quando a requisição não especifica "
        "os próprios.",
    "fusion.mode.autoHelp":
        "Escolhe um conjunto diverso de modelos da sua Cadeia de Fallback, "
        "classificados pela estratégia de roteamento ativa.",
    "fusion.mode.explicitHelp":
        "Usa sempre os modelos específicos que você escolher abaixo.",
    "fusion.panelSizeHelp":
        "Quantos modelos diversos escolher automaticamente (1–{max}).",
    "fusion.judgeHelp":
        "O modelo que sintetiza as respostas do painel numa só. Automático "
        "usa seu modelo melhor classificado disponível.",
    "fusion.exposePanelHelp":
        "Anexa a resposta de cada modelo e os metadados do juiz sob um campo "
        "x_fusion na resposta.",
    "fusion.howToUseHelp":
        "Envie uma requisição de chat normal com model \"fusion\". Estas "
        "configurações são o padrão; qualquer requisição pode sobrescrevê-las "
        "com um campo \"fusion\".",

    # ── chains / tiers / search / decision / freeTier ───────────────────────
    "chains.strategyHint":
        "Como esta cadeia classifica seus modelos. Herdar usa a configuração "
        "global.",
    "chains.activateHint":
        "Torna esta a cadeia que a tabela abaixo edita e pela qual auto "
        "roteia.",
    "chains.rulesSavedHint":
        "Modelos do catálogo com estas palavras no nome entram nesta cadeia "
        "automaticamente.",
    "tiers.description":
        "Ordem estrita opcional para grupos de modelos nesta cadeia. Sem "
        "níveis, o roteamento funciona como hoje.",
    "search.keysSectionHint":
        "Chaves de busca na web. Usadas por /v1/search e pela busca web do "
        "Claude Code / Codex, nunca para chat.",
    "search.agentsHint":
        "— também responde buscas web do Claude Code e Codex. Motores novos "
        "chegam ao Premium primeiro e ao Free 30 dias depois.",
    "decision.notRoutingHint":
        "— separada do chat. O roteamento de chat só os usa quando a "
        "estratégia Decision routing está ligada.",
    "freeTier.poolBudgetTitle":
        "Uma cota mensal para o pool inteiro, escalada pelas {count} chaves "
        "usáveis nesta plataforma. Todo modelo listado sob ele desce do "
        "mesmo orçamento.",

    # ── penaltyInspector / playground / embeddings / backups ────────────────
    "penaltyInspector.clearAllHint":
        "Levante agora todos os cooldowns, penalidades e sequências de "
        "falhas. A pressão se reconstrói a partir dos próximos resultados "
        "ao vivo.",
    "playground.samplingHelp":
        "Desligado, aplica-se o padrão do próprio provedor. Só os controles "
        "que você liga são enviados.",
    "playground.reasoningHelp":
        "Quanto o modelo pensa antes de responder. Salvo por modelo.",
    "embeddings.description":
        "Embeddings fazem fallback só dentro de uma família: o mesmo modelo "
        "servido por outro provedor. Vetores de modelos diferentes são "
        "incompatíveis, então o roteador nunca troca entre famílias.",
    "backups.description":
        "Salve os dados de roteamento num arquivo .sql ao lado do banco de "
        "dados e restaure-os mais tarde.",
    "keys.proxyEnvHintBefore":
        "Também configurável pela variável de ambiente",
}


def apply() -> int:
    locale = json.loads(LOCALE.read_text(encoding="utf-8"))
    changed: list[str] = []
    for dotted, text in HORELLM_PT.items():
        parts = dotted.split(".")
        node = locale
        for part in parts[:-1]:
            node = node.get(part) if isinstance(node, dict) else None
            if not isinstance(node, dict):
                break
        key = parts[-1]
        if not isinstance(node, dict) or key not in node:
            print(f"MISSING KEY: {dotted}", file=sys.stderr)
            return 1
        if node[key] != text:
            node[key] = text
            changed.append(dotted)
    LOCALE.write_text(
        json.dumps(locale, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"applied {len(changed)} strings")
    return 0


if __name__ == "__main__":
    sys.exit(apply())
