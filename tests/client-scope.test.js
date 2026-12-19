import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Regression: DigestButton is a sibling of apply(), so the browser-side ctx
// is not in its lexical scope. Clicking used to throw "ctx is not defined"
// right before the command was sent to the Host.
test('DigestButton uses the command bridge injected from apply, never a free ctx variable', () => {
  // Git for Windows may check the source out with CRLF; normalize before
  // finding the component boundary so the regression works on every runner.
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8').replace(/\r\n?/g, '\n');
  const start = source.indexOf('function DigestButton(');
  const end = source.indexOf('\n    return {\n      inject:', start);
  assert.ok(start > 0 && end > start, 'DigestButton component boundaries');
  // Ignore explanatory comments when looking for a free `ctx` reference.
  const component = source.slice(start, end).replace(/^\s*\/\/.*(?:\r?\n|$)/gm, '');
  assert.deepEqual(component.match(/\bctx\b/g), null);
  assert.match(component, /function DigestButton\(\{[^}]*executeCommand[^}]*\}\)/);
  assert.match(component, /const result = await executeCommand\(line\);/);
  assert.match(source, /executeCommand: \(line\) => ctx\.remote\.commands\.execute\(props\.sessionId, line, \[\]\)/);
  assert.match(component, /\/group-digest --date=\$\{range\.date\} --from=\$\{range\.startTime\} --to=\$\{range\.endTime\}/);
});

function loadClientPlugin() {
  let definition;
  const previousWindow = globalThis.window;
  globalThis.window = { __ModuleLoader__: { load(value) { definition = value } } };
  try {
    // A query string forces a fresh module instance for every test run.
    return import(new URL(`../client.js?client-scope=${Date.now()}-${Math.random()}`, import.meta.url).href)
      .then(() => {
        assert.equal(definition.id, 'dsh-moect-group-digest');
        const React = {
          Fragment: Symbol('Fragment'),
          createElement(type, props, ...children) { return { type, props, children } },
          createPortal(node) { return node },
          useSyncExternalStore() { return {} },
        };
        return definition.factory((name) => {
          if (name === 'react') return React;
          if (name === 'react-dom') return { createPortal() { return null } };
          throw new Error(`unexpected module: ${name}`);
        });
      })
      .finally(() => {
        if (previousWindow === undefined) delete globalThis.window;
        else globalThis.window = previousWindow;
      });
  } catch (error) {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    throw error;
  }
}

// Regression: injecting only 'remote' is not enough for ctx.remote.commands.
// Cordis answered the click with: cannot get property "remote.commands" without inject.
test('client plugin declares every Cordis service it reads, including remote.commands', async () => {
  const plugin = await loadClientPlugin();
  assert.ok(Array.isArray(plugin.inject));
  for (const service of ['slots', 'locale', 'remote', 'remote.commands']) {
    assert.ok(plugin.inject.includes(service), `missing Cordis inject declaration: ${service}`);
  }
});

test('the installed slot handler sends the digest line through ctx.remote.commands.execute', async () => {
  const plugin = await loadClientPlugin();
  const calls = [];
  let registered;
  const ctx = {
    effect(fn) { return fn() },
    locale: {
      register() { return () => {} },
      bind() { return (key) => key },
      subscribe() { return () => {} },
      getSnapshot() { return {} },
    },
    slots: {
      inject(name, callback) { return callback() },
      register(options, component) { registered = { options, component }; return () => {} },
    },
    remote: {
      commands: {
        async execute(...args) { calls.push(args); return { ok: true, value: { result: { kind: 'success' } } } },
      },
    },
  };
  plugin.apply(ctx);
  assert.equal(registered.options.id, 'moect-group-digest');
  const seat = registered.component({ sessionId: 'session-test', useSessionStatus: () => ({}) });
  assert.equal(typeof seat.props.executeCommand, 'function');
  const line = '/group-digest --date=2026-12-19 --from=09:30 --to=18:45';
  const result = await seat.props.executeCommand(line);
  assert.deepEqual(calls, [['session-test', line, []]]);
  assert.equal(result.ok, true);
});
