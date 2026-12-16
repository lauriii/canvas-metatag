# AI: check the prompt's own access on its edit and delete forms

**Draft — not posted.** For the AI module's issue queue on drupal.org
(project `ai`). Before posting, search the queue for issues about
`ai_prompt` access, `hook_ai_prompt_access` and the Prompt Library's routes,
and re-check the routes against the AI module's current release (written
against 1.5.2). A person posts it. No agent does.

What the module does once this lands:

- `canvas_metatag_ai` deletes `src/Routing/RouteSubscriber.php` and its
  service, the ARCHITECTURE §15 sentence and §16 row about it, and the
  "Other modules" paragraph in `docs/developers.md`.
- `PromptsTest::testDefaultPromptsCannotBeDeleted` keeps passing unchanged:
  it then tests the AI module's own route.
- The submodule's `ai` dependency is raised to the release with the fix.

```markdown
Title: Prompt Library edit and delete forms ignore hook_ai_prompt_access()

Description:

<h3 id="problem">Problem/Motivation</h3>

<code>ai.routing.yml</code> gives <code>entity.ai_prompt.edit_form</code> and <code>entity.ai_prompt.delete_form</code> only <code>_permission: 'manage ai prompts'</code>. Neither route checks the prompt's own entity access.

A module can implement <code>hook_ai_prompt_access()</code> to protect a prompt it depends on, for example to forbid deleting the default prompt of its prompt type. The Prompt Library's list hides the Delete operation for that prompt, because the list builder asks for entity access. But anyone with "manage ai prompts" can still open <code>/admin/config/ai/prompts/{ai_prompt}/delete</code> directly and delete it.

Today a module that needs this has to alter the AI module's route itself, which changes the route for every prompt on the site.

<h3 id="steps">Steps to reproduce</h3>

<ol>
<li>Install the AI module and a small module that implements <code>hook_ai_prompt_access()</code> and returns <code>AccessResult::forbidden()</code> for <code>delete</code> on one prompt.</li>
<li>As a user with "manage ai prompts", open the Prompt Library. The prompt has no Delete operation.</li>
<li>Open <code>/admin/config/ai/prompts/{that prompt's id}/delete</code> and confirm. The prompt is deleted.</li>
</ol>

<h3 id="proposed-resolution">Proposed resolution</h3>

Use entity access on both routes, as core's config entity routes do:

<ul>
<li><code>entity.ai_prompt.edit_form</code>: <code>_entity_access: 'ai_prompt.update'</code></li>
<li><code>entity.ai_prompt.delete_form</code>: <code>_entity_access: 'ai_prompt.delete'</code></li>
</ul>

<code>AiPrompt</code> has no access handler of its own, so the default handler still grants both through its <code>admin_permission</code>, "manage ai prompts". Nothing changes for a prompt that no module protects. Alternatively, declare <code>route_provider</code> with <code>AdminHtmlRouteProvider</code> and drop the hand-written routes.

<h3 id="remaining-tasks">Remaining tasks</h3>

<ul>
<li>A kernel or functional test: a prompt forbidden by <code>hook_ai_prompt_access()</code> gets 403 on both forms, and an ordinary prompt still opens for "manage ai prompts".</li>
</ul>

<h3 id="ui-changes">User interface changes</h3>

None for ordinary prompts. A protected prompt's edit or delete form answers "Access denied" when opened by its address.

<h3 id="api-changes">API changes</h3>

None. <code>hook_ai_prompt_access()</code> starts to apply on these two routes.
```
