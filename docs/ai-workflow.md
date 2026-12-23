# Fluxo de Trabalho com IA e Roteamento de Modelos

Este guia define as boas práticas de gerenciamento de contexto e seleção de modelos para o pipeline de desenvolvimento assistido por IA do projeto. O objetivo é maximizar a precisão arquitetural e evitar o esgotamento prematuro da janela de contexto e das cotas de uso.

---

## 1. Matriz de Seleção por Nível Cognitivo (Agnóstico)

Em vez de fixar um único modelo pesado durante todo o desenvolvimento, escolha o **tier do modelo** e o **nível de esforço (`effort`)** conforme a natureza de cada etapa do pipeline:

| Perfil da Tarefa                                                         | Tier Recomendado          | Effort           | Exemplos no Pipeline                                                       | Exemplos de Modelos (Referência)                             |
| :----------------------------------------------------------------------- | :------------------------ | :--------------- | :------------------------------------------------------------------------- | :----------------------------------------------------------- |
| **Arquitetura e Trade-offs** (decisões abertas, alto impacto estrutural) | **Frontier / Reasoning**  | `high`           | `/research`, desenho de contratos cross-layer, depuração crítica           | Gemini 4 Carbon, Claude Opus, GPT-5 / o3                     |
| **Planejamento Detalhado e Review** (decomposição técnica, contratos)    | **Frontier / Mid-High**   | `medium`         | `/plan-build`, `/plan-test-specs`, revisão crítica de código               | Gemini 4 Carbon / Neon, Claude Sonnet / Opus                 |
| **Execução Agêntica e Código** (roteiro definido, escrita + testes)      | **Balanced / Coding**     | `medium`         | `/implement` (1–2 SIs por sessão), `/screen-inventory`, `/plan-resolve`    | Gemini 4 Neon / Hydrogen, Claude Sonnet                      |
| **Orquestração e Auditoria** (regras determinísticas, grep, checklists)  | **Fast / Lightweight**    | `low` / `medium` | `/decide`, `/plan-context`, `/plan-validate`, `/git-commit`                | Gemini 4 Hydrogen / Argon, Claude Haiku                      |
| **Subagentes Leitores / Extratores** (leitura restrita, sem escrita)     | **Fast (`model: flash`)** | `low`            | `decisions-reader`, `decisions-correlator`, `phases-reader`, `plan-reader` | Alias `flash` (resolve para o tier rápido do provedor ativo) |

---

## 2. Portabilidade no Repositório (`.agents/`)

Para manter o projeto compatível com qualquer provedor de IA utilizado pela equipe:

- **Skills agnósticas (`.agents/skills/*/SKILL.md`):** Não fixe nomes específicos de modelos (como `gemini-4-carbon` ou `claude-opus`) no frontmatter das _skills_. Deixe a escolha sob controle da sessão do usuário.
- **Aliases abstratos nos subagentes (`.agents/agents/*.md`):** Utilize apenas aliases genéricos suportados pelo runtime (ex.: `model: flash` para agentes exclusivamente leitores ou `model: inherit` para herdar a sessão atual), evitando erros de modelo indisponível em contas de terceiros.
- **Overrides locais fora do Git:** Configurações pessoais de modelo padrão ou limites devem residir exclusivamente nos arquivos locais da máquina do desenvolvedor (`~/.gemini/`, `~/.claude/` ou `~/.config/antigravity/`).

---

## 3. Higiene da Janela de Contexto

O pipeline deste projeto é **orientado a artefatos em disco** (`docs/decisions/`, `context.md`, `validation.md`, `library-refs.md`). Nenhum estágio depende do histórico conversacional da etapa anterior.

1. **Sessões _stateless_ entre etapas:** Execute `/clear` imediatamente após concluir `/research`, `/plan-context` e `/plan-build`. A etapa seguinte lerá o estado atualizado diretamente do disco.
2. **Escopo curto no `/implement`:** Implemente no máximo **1 ou 2 _Step Implementations_ (SIs)** por sessão limpa. Execute apenas os testes unitários/e2e pertinentes ao módulo alterado antes de limpar a sessão.
3. **Commits em sessão limpa:** Após finalizar e validar um SI, limpe o histórico (`/clear`) antes de gerar mensagens de commit ou analisar diffs, evitando reprocessar logs e leituras antigas da implementação.
