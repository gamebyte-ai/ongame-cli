---
name: character-cloth
description: When a rigged GLB character needs a cape, apron, skirt or other loose cloth that swings in its walk or run, on a machine with a CUDA GPU — bake the cloth with the gated cloth procedure and its template, then check it against the procedure's pass bar.
---

Read and apply [the mandatory game rules](../game-design/game-rules.md) for every build and later change.

**Use it** when a 3D character already has a rig and its walk or run clips, and the request is cloth that moves on
its own: "give him a cape", "the skirt should swing", "add an apron that flows when she runs".

**Skip it** for cloth painted into the texture or modelled stiff on the body, for 2D sprites, and when the machine
has no CUDA GPU. In that last case, say the cloth bake needs a CUDA GPU and stop.

1. Call `knowledge_get({ key: "pattern:character-cloth" })` and follow the returned procedure in its order,
   including its pass bar and its known limits.
2. Call `template_get({ key: "template:character-cloth", part: 1 })`. When the answer carries `parts`, fetch every
   part up to `parts` and join their `content` in order before you use it. Adapt it as the template's comments say.
3. Check every clip the procedure names against its pass bar, and show the user the result before the cloth goes
   into the game.

If `knowledge_get` or `template_get` is unavailable, gated or returns nothing, say so and report the cloth as not
built. Do not substitute a remembered or improvised version of the procedure or its settings.
