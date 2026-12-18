# A2UI Café

An Angular playground that demonstrates agent-generated UI with A2UI 1.0. The agent may compose
only components from the shared café catalog; Angular renders those components natively. The
model sends declarative messages, never HTML or executable JavaScript.

## Run locally

Set an OpenAI API key in the server environment, then serve the Nx project:

```powershell
$env:OPENAI_API_KEY = 'your-key'
npx nx serve a2ui-demo
```

`OPENAI_MODEL` optionally selects a Chat Completions model; the default is `gpt-4.1-mini`.
Without a key, the playground shows a clear configuration error. The **Replay** page works offline
and lets you step through a recorded `createSurface`, `updateComponents`, and `updateDataModel`
sequence.

## Learn the protocol

Open the [HTML guide for Angular engineers](./a2ui-guide.html) in a browser for a walkthrough
from the initial prompt to a rendered surface and a follow-up action.

- **Playground** sends a prompt to the Express endpoint. The server streams model output through
  `@a2ui/agent`, which compiles the A2UI Express format and validates the messages against the
  catalog before forwarding them as server-sent events.
- **Catalog** lists the components available to the model, including the custom `CafeMenuItem`
  Angular component and the A2UI Basic catalog components.
- **Replay** applies a saved v1.0 message stream one message at a time and shows the resulting
  surface beside the JSON.
- **Inspect messages** in the playground to see both agent-to-renderer messages and renderer
  actions.

The renderer and agent use the same `CAFE_CATALOG_ID` and `CafeMenuItemApi` schema. The server
looks up selected item IDs in its menu before treating a `place_order` action as an order, and the
OpenAI credential is read only from the server environment.

## Nx targets

```powershell
npx nx build a2ui-demo
npx nx test a2ui-demo
npx nx oxlint a2ui-demo
```
