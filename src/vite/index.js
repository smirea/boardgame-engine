import { basename, relative, sep } from "node:path";
import { parse } from "svelte/compiler";

const SVELTE_ENTRY = "@stefan.inc/boardgame-engine/svelte";
const BROWSER_ENTRY = "@stefan.inc/boardgame-engine/browser";
const FEEDBACK_ENTRY = "@stefan.inc/boardgame-engine/feedback";
const EXTERNAL_FEEDBACK_ENTRY = "@stefan.inc/feedback-engine/svelte";

const PING_ATTRS = new Set(["data-ping", "data-ping-group", "data-ping-fallback"]);
const PINGABLE_COMPONENTS = new Set(["DeckPile", "HandFan", "CardSpread", "TopTip", "VoteButton"]);

/**
 * Component name from its file path, matching `@stefan.inc/feedback-engine/vite`.
 *
 * @param {string} file
 */
export function componentName(file) {
  const pascal = (/** @type {string} */ text) =>
    text
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join("");
  const stem = basename(file).replace(/\.svelte$/, "");
  if (!stem.startsWith("+")) return pascal(stem) || "Component";
  const folders = file.split("/").slice(0, -1);
  const routes = folders.lastIndexOf("routes");
  return pascal([...folders.slice(routes + 1), stem].join(" "));
}

/**
 * Props and `$state` bindings for bare `feedback()` calls imported from `@stefan.inc/boardgame-engine/feedback`.
 *
 * @param {any} instance
 * @returns {string[]}
 */
function dataNames(instance) {
  /** @type {string[]} */
  const names = [];
  for (const statement of instance?.content.body ?? []) {
    if (statement.type !== "VariableDeclaration") continue;
    for (const { id, init } of statement.declarations) {
      if (init?.type !== "CallExpression") continue;
      const callee = init.callee.type === "MemberExpression" ? init.callee.object : init.callee;
      if (callee.type !== "Identifier") continue;
      if (callee.name === "$state" && id.type === "Identifier") names.push(id.name);
      if (callee.name !== "$props") continue;
      if (id.type === "Identifier") names.push(`...${id.name}`);
      for (const property of id.type === "ObjectPattern" ? id.properties : []) {
        if (property.type !== "Property") continue;
        const value =
          property.value.type === "AssignmentPattern" ? property.value.left : property.value;
        if (value.type === "Identifier") names.push(value.name);
      }
    }
  }
  return names;
}

/**
 * Unwraps `fn(...)` or `fn.at(...)(...)` and returns the root identifier name when present.
 *
 * @param {any} expression
 * @returns {{ name: string, alreadyAt: boolean, calleeEnd: number } | null}
 */
function callRoot(expression) {
  if (!expression || expression.type !== "CallExpression") return null;
  if (expression.callee.type === "Identifier") {
    return { name: expression.callee.name, alreadyAt: false, calleeEnd: expression.callee.end };
  }
  if (
    expression.callee.type === "CallExpression" &&
    expression.callee.callee?.type === "MemberExpression" &&
    expression.callee.callee.object?.type === "Identifier" &&
    expression.callee.callee.property?.type === "Identifier" &&
    expression.callee.callee.property.name === "at"
  ) {
    return {
      name: expression.callee.callee.object.name,
      alreadyAt: true,
      calleeEnd: expression.callee.callee.object.end,
    };
  }
  return null;
}

/**
 * Rewrites `{@attach pingable(...)}` and `{@attach feedback(...)}` (from `@stefan.inc/boardgame-engine/feedback`)
 * with build-time `file:line` locations, and attaches automatic Feedback Engine mapping to any element
 * carrying `data-ping`, `data-ping-group`, `data-ping-fallback`, or `{...pingAttrs(...)}` that does not
 * already declare a Feedback tag.
 *
 * @param {string} content
 * @param {string} file Path from project root using `/` separators.
 * @returns {string | undefined}
 */
export function transformPingFeedback(content, file) {
  if (
    !content.includes("data-ping") &&
    !content.includes(SVELTE_ENTRY) &&
    !content.includes(BROWSER_ENTRY) &&
    !content.includes(FEEDBACK_ENTRY)
  ) {
    return undefined;
  }

  const ast = parse(content, { modern: true, filename: file });
  /** @type {Set<string>} */
  const pingableLocals = new Set();
  /** @type {Set<string>} */
  const pingAttrsLocals = new Set();
  /** @type {Set<string>} */
  const bgeFeedbackLocals = new Set();
  /** @type {Set<string>} */
  const externalFeedbackLocals = new Set();
  /** @type {Set<string>} */
  const pingableComponentLocals = new Set();
  /** @type {Set<string>} */
  const existingHelpers = new Set();

  for (const script of [ast.instance, ast.module]) {
    for (const node of script?.content.body ?? []) {
      if (node.type !== "ImportDeclaration") continue;
      const source = node.source.value;
      for (const specifier of node.specifiers) {
        if (specifier.type !== "ImportSpecifier" || specifier.imported.type !== "Identifier") {
          continue;
        }
        const imported = specifier.imported.name;
        const local = specifier.local.name;
        if ((source === SVELTE_ENTRY || source === FEEDBACK_ENTRY) && imported === "pingable") {
          pingableLocals.add(local);
        }
        if (source === SVELTE_ENTRY && PINGABLE_COMPONENTS.has(imported)) {
          pingableComponentLocals.add(local);
        }
        if ((source === BROWSER_ENTRY || source === SVELTE_ENTRY) && imported === "pingAttrs") {
          pingAttrsLocals.add(local);
        }
        if (source === FEEDBACK_ENTRY && imported === "feedback") {
          bgeFeedbackLocals.add(local);
        }
        if (source === EXTERNAL_FEEDBACK_ENTRY && imported === "feedback") {
          externalFeedbackLocals.add(local);
        }
        if (
          source === SVELTE_ENTRY &&
          (imported === "__bgePingFeedback" || imported === "__bgeExplicitFeedback")
        ) {
          existingHelpers.add(imported);
        }
      }
    }
  }

  /** @type {{ at: number, text: string }[]} */
  const edits = [];
  const nameJson = JSON.stringify(componentName(file));
  const names = dataNames(ast.instance);
  const bareFeedbackData = names.length ? `, () => ({ ${names.join(", ")} })` : "";
  let needPingHelper = false;
  let needExplicitHelper = false;

  const lineAt = (/** @type {number} */ offset) => content.slice(0, offset).split("\n").length;

  /** @param {any} element */
  const processElement = (element) => {
    const attrs = element.attributes ?? [];
    let hasPingable = false;
    let hasBgeFeedback = false;
    /** @type {any} */
    let externalFeedbackAttr = null;
    let hasDomPing = false;
    let firstPingOffset = -1;
    let noFeedback = false;
    let alreadyHasHelper = false;

    for (const attr of attrs) {
      if (attr.type === "Attribute") {
        if (attr.name === "data-ping-no-feedback") {
          noFeedback = true;
        } else if (PING_ATTRS.has(attr.name)) {
          hasDomPing = true;
          if (firstPingOffset === -1) firstPingOffset = attr.start;
        }
      } else if (attr.type === "SpreadAttribute") {
        const root = callRoot(attr.expression);
        if (root && pingAttrsLocals.has(root.name)) {
          hasDomPing = true;
          if (firstPingOffset === -1) firstPingOffset = attr.start;
        }
      } else if (attr.type === "AttachTag") {
        const root = callRoot(attr.expression);
        if (!root) continue;
        if (root.name === "__bgePingFeedback" || root.name === "__bgeExplicitFeedback") {
          alreadyHasHelper = true;
        } else if (pingableLocals.has(root.name)) {
          hasPingable = true;
          if (!root.alreadyAt) {
            const loc = JSON.stringify(`${file}:${lineAt(attr.expression.start)}`);
            edits.push({
              at: root.calleeEnd,
              text: `.at(${loc}, ${nameJson})`,
            });
          }
        } else if (bgeFeedbackLocals.has(root.name)) {
          hasBgeFeedback = true;
          if (!root.alreadyAt) {
            const loc = JSON.stringify(`${file}:${lineAt(attr.expression.start)}`);
            const bare = attr.expression.arguments.length === 0 ? bareFeedbackData : "";
            edits.push({
              at: root.calleeEnd,
              text: `.at(${loc}, ${nameJson}${bare})`,
            });
          }
        } else if (externalFeedbackLocals.has(root.name)) {
          externalFeedbackAttr = attr;
        }
      }
    }

    if (!hasDomPing || hasPingable || noFeedback || alreadyHasHelper) return;

    if (hasBgeFeedback) {
      // `@stefan.inc/boardgame-engine/feedback`'s `feedback()` already marks explicit feedback.
      return;
    }

    if (externalFeedbackAttr) {
      needExplicitHelper = true;
      edits.push({
        at: externalFeedbackAttr.start,
        text: "{@attach __bgeExplicitFeedback()} ",
      });
      return;
    }

    const lastAttr = attrs[attrs.length - 1];
    if (!lastAttr) return;
    needPingHelper = true;
    const loc = JSON.stringify(`${file}:${lineAt(firstPingOffset)}`);
    edits.push({
      at: lastAttr.end,
      text: ` {@attach __bgePingFeedback(${loc}, ${nameJson})}`,
    });
  };

  /** @param {any} node */
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (node.type === "RegularElement" || node.type === "SvelteElement") {
      processElement(node);
    } else if (node.type === "Component" && pingableComponentLocals.has(node.name)) {
      const attrs = node.attributes ?? [];
      const hasSource = attrs.some(
        (/** @type {any} */ attr) => attr.type === "Attribute" && attr.name === "feedbackSource",
      );
      const hasPingProp = attrs.some(
        (/** @type {any} */ attr) =>
          attr.type === "Attribute" &&
          (attr.name === "ping" || attr.name === "pingTarget" || attr.name === "pingOf"),
      );
      if (!hasSource && hasPingProp) {
        const lastAttr = attrs[attrs.length - 1];
        if (lastAttr) {
          const loc = JSON.stringify(`${file}:${lineAt(node.start)}`);
          edits.push({ at: lastAttr.end, text: ` feedbackSource=${loc}` });
        }
      }
    } else if (node.type === "AttachTag") {
      const root = callRoot(node.expression);
      if (root && !root.alreadyAt) {
        if (pingableLocals.has(root.name)) {
          const loc = JSON.stringify(`${file}:${lineAt(node.expression.start)}`);
          edits.push({ at: root.calleeEnd, text: `.at(${loc}, ${nameJson})` });
        } else if (bgeFeedbackLocals.has(root.name)) {
          const loc = JSON.stringify(`${file}:${lineAt(node.expression.start)}`);
          const bare = node.expression.arguments.length === 0 ? bareFeedbackData : "";
          edits.push({ at: root.calleeEnd, text: `.at(${loc}, ${nameJson}${bare})` });
        }
      }
      return;
    }

    for (const key of [
      "fragment",
      "nodes",
      "consequent",
      "alternate",
      "body",
      "fallback",
      "pending",
      "then",
      "catch",
    ]) {
      visit(node[key]);
    }
    if (node.type !== "RegularElement" && node.type !== "SvelteElement") {
      visit(node.attributes);
    }
  };

  visit(ast.fragment);
  if (edits.length === 0) return undefined;

  /** @type {string[]} */
  const importsToAdd = [];
  if (needPingHelper && !existingHelpers.has("__bgePingFeedback")) {
    importsToAdd.push("__bgePingFeedback");
  }
  if (needExplicitHelper && !existingHelpers.has("__bgeExplicitFeedback")) {
    importsToAdd.push("__bgeExplicitFeedback");
  }
  if (importsToAdd.length > 0) {
    const stmt = `import { ${importsToAdd.join(", ")} } from ${JSON.stringify(SVELTE_ENTRY)};`;
    if (ast.instance) {
      edits.push({ at: ast.instance.content.start, text: `\n  ${stmt}\n` });
    } else {
      edits.push({ at: 0, text: `<script>\n  ${stmt}\n</script>\n` });
    }
  }

  let code = content;
  for (const edit of edits.toSorted((a, b) => b.at - a.at)) {
    code = code.slice(0, edit.at) + edit.text + code.slice(edit.at);
  }
  return code;
}

/**
 * Svelte preprocessor that gives every `{@attach pingable(...)}`, raw `data-ping*`, and
 * `{...pingAttrs(...)}` element its exact `file:line` and automatic Feedback Engine mapping in both
 * development and production builds.
 *
 * Add alongside `feedbackEngine()` in `sveltekit({ preprocess: [boardgameFeedback(), feedbackEngine()] })`.
 *
 * @param {{ root?: string }} [options]
 */
export function boardgameFeedback(options = {}) {
  const root = options.root ?? process.cwd();
  return {
    name: "boardgame-feedback",
    /** @param {{ content: string, filename?: string }} input */
    markup({ content, filename }) {
      if (!filename || filename.includes("node_modules")) return undefined;
      const code = transformPingFeedback(content, relative(root, filename).split(sep).join("/"));
      return code === undefined ? undefined : { code };
    },
  };
}
