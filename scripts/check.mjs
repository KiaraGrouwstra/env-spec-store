// Check env-spec files (https://varlock.dev/env-spec/overview/), and write
// the catalog of the files as JSON to standard output.
//
// Usage: node check.mjs <parser> <url> <file>.env.schema...
//
// `<parser>` is the path of the `index.mjs` file of the npm package
// `@env-spec/parser`. `<url>` is the URL of the directory of the files.
//
// Each file must start with a header that ends with `# ---`. The first line
// of the header tells what the file is about. Each variable must have a
// description. Only the decorators and the types of varlock are permitted,
// and the values must be static.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

const [parserPath, url, ...files] = process.argv.slice(2);
const { parseEnvSpecDotEnvFile, ParsedEnvSpecFunctionCall } = await import(
  pathToFileURL(parserPath).href
);

const rootDecorators = new Set(["defaultRequired", "defaultSensitive"]);
const itemDecorators = new Set([
  "type",
  "required",
  "optional",
  "sensitive",
  "public",
  "example",
  "docsUrl",
]);
const types = new Set([
  "string",
  "number",
  "integer",
  "boolean",
  "port",
  "url",
  "email",
  "ip",
  "semver",
  "isoDate",
  "uuid",
  "md5",
]);

let failed = false;
const catalog = [];
for (const file of files) {
  const name = basename(file, ".env.schema");
  const fail = (message) => {
    console.error(`${file}: ${message}`);
    failed = true;
  };
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(name)) {
    fail("use lowercase letters, digits, '.' and '-' in the name.");
  }
  const text = readFileSync(file, "utf8");
  let parsed;
  try {
    parsed = parseEnvSpecDotEnvFile(text);
  } catch (error) {
    fail(error.message);
    continue;
  }
  if (!parsed.header) fail("a header that ends with `# ---` is necessary.");
  for (const decorator of parsed.decoratorsArray ?? []) {
    if (!rootDecorators.has(decorator.name)) {
      fail(`root decorator \`@${decorator.name}\` is not permitted.`);
    }
  }

  const variables = [];
  for (const item of parsed.configItems) {
    const where = `variable \`${item.key}\``;
    const description = item.description.split("\n").join(" ").trim();
    if (description === "") fail(`${where}: a description is necessary.`);
    const variable = { name: item.key, description };
    for (const decorator of item.decoratorsArray) {
      if (!itemDecorators.has(decorator.name)) {
        fail(`${where}: decorator \`@${decorator.name}\` is not permitted.`);
      } else if (decorator.name === "type") {
        const call = decorator.data.value;
        if (call instanceof ParsedEnvSpecFunctionCall) {
          if (call.name !== "enum")
            fail(`${where}: type \`${call.name}\` is not permitted.`);
          variable.type = "enum";
          variable.enum = call.simplifiedArgs.map(String);
        } else if (types.has(decorator.simplifiedValue)) {
          variable.type = decorator.simplifiedValue;
        } else {
          fail(
            `${where}: type \`${decorator.simplifiedValue}\` is not permitted.`,
          );
        }
      } else if (decorator.name === "sensitive") {
        variable.sensitive = decorator.simplifiedValue !== false;
      }
    }
    if (item.value instanceof ParsedEnvSpecFunctionCall) {
      fail(`${where}: only a static value is permitted.`);
    } else if (item.value !== undefined) {
      const value = String(item.value.unescapedValue);
      if (value !== "") variable.default = value;
    }
    variables.push(variable);
  }
  if (variables.length === 0) fail("at least one variable is necessary.");

  catalog.push({
    name,
    description: text.split("\n")[0].replace(/^# */, ""),
    url: `${url}/${basename(file)}`,
    variables,
  });
}

if (failed) process.exit(1);
catalog.sort((a, b) => a.name.localeCompare(b.name));
console.log(JSON.stringify({ version: 1, schemas: catalog }, null, 2));
