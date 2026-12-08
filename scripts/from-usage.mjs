// Write an env-spec file (https://varlock.dev/env-spec/overview/) to standard
// output from the environment variables of the flags and the arguments of a
// usage spec (https://usage.jdx.dev/spec/), and of the properties of its
// configuration.
//
// Usage: node from-usage.mjs <url> < <spec>.json
//
// The input is the output of `usage generate json`. `<url>` is the URL of the
// usage spec, which the header of the output tells. Hidden flags and
// arguments are ignored. When more than one flag has the same variable, the
// description is that of the first flag.

const url = process.argv[2];
const spec = JSON.parse(await new Response(process.stdin).text());

const quote = (value) =>
  /^[\w./:,+-]*$/.test(value) ? value : JSON.stringify(value);

const sentence = (text) => {
  text = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");
  if (text.startsWith("@")) text = `\`${text}\``;
  return /[.!?:]$/.test(text) || text === "" ? text : `${text}.`;
};

const variables = new Map();
const add = (key, item, usage, command) => {
  if (item.hide) return;
  const known = variables.get(key);
  if (known) {
    known.uses.push([usage, command]);
    return;
  }
  variables.set(key, { item, uses: [[usage, command]] });
};

const walk = (command) => {
  const name = command.full_cmd.length
    ? `${spec.bin} ${command.full_cmd.join(" ")}`
    : spec.bin;
  for (const flag of command.flags ?? []) {
    if (flag.env)
      add(flag.env, { ...flag, kind: "flag" }, flag.usage.split(" ")[0], name);
  }
  for (const arg of command.args ?? []) {
    if (arg.env) add(arg.env, { ...arg, kind: "arg" }, `<${arg.name}>`, name);
  }
  for (const sub of Object.values(command.subcommands ?? {})) walk(sub);
};
walk(spec.cmd);
const configTypes = {
  bool: "boolean",
  boolean: "boolean",
  int: "integer",
  integer: "integer",
  float: "number",
  number: "number",
};
for (const [key, prop] of Object.entries(spec.config?.props ?? {})) {
  for (const env of prop.envs ?? (prop.env ? [prop.env] : [])) {
    add(
      env,
      {
        ...prop,
        kind: "prop",
        type: configTypes[prop.data_type],
        default: prop.default == null ? [] : [String(prop.default)],
      },
      key,
      "configuration",
    );
  }
}

const version = spec.version ? ` ${spec.version}` : "";
const lines = [
  `# Environment variables of ${spec.bin}${version}.`,
  `# Made by \`scripts/from-usage.mjs\` from ${url}.`,
  "# @defaultRequired=false",
  "# ---",
];
const code = (texts) => [...new Set(texts)].map((t) => `\`${t}\``).join(", ");
const where = (uses) => {
  const flags = uses.filter(([, command]) => command !== "configuration");
  const props = uses.filter(([, command]) => command === "configuration");
  const commands = new Set(flags.map(([, command]) => command));
  const parts = [];
  if (commands.size === 1) {
    parts.push(`${code(flags.map(([u]) => u))} of \`${[...commands][0]}\``);
  } else if (commands.size > 1) {
    parts.push(
      `${code(flags.map(([u]) => u))} of ${commands.size} commands of \`${spec.bin}\``,
    );
  }
  if (props.length) {
    parts.push(
      `${code(props.map(([u]) => u))} of the configuration of \`${spec.bin}\``,
    );
  }
  return parts.join(" and ");
};
for (const [key, { item, uses }] of variables) {
  const help = sentence(item.help ?? "");
  lines.push("", `# ${help ? `${help} ` : ""}Sets ${where(uses)}.`);
  const arg = item.kind === "flag" ? item.arg : item;
  if (item.kind === "prop") {
    if (item.type) lines.push(`# @type=${item.type}`);
  } else if (item.kind === "flag" && !arg) {
    lines.push(`# @type=${item.count ? "integer" : "boolean"}`);
  } else if (arg.choices?.choices?.length) {
    lines.push(`# @type=enum(${arg.choices.choices.map(quote).join(", ")})`);
  }
  const value = item.default?.length === 1 ? item.default[0] : "";
  lines.push(`${key}=${quote(value)}`);
}
console.log(lines.join("\n"));
