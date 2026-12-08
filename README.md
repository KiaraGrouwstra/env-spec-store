# env-spec store

A central collection of [@env-spec](https://varlock.dev/env-spec) schemas, as used by [varlock](https://github.com/dmno-dev/varlock), similar to what [SchemaStore](https://github.com/SchemaStore/schemastore) is for JSON Schema.

An @env-spec schema is a `.env.schema` file that describes the environment variables of a program: their types, defaults, descriptions and which values are sensitive.

## Use

The schemas are in [`schemas/`](schemas), and on https://kiaragrouwstra.github.io/env-spec-store/schemas/.

[`catalog.json`](catalog.json), also on https://kiaragrouwstra.github.io/env-spec-store/catalog.json, lists all the schemas with their variables.

To use a schema in a project, copy it to `.env.schema`.

## Sources

- Schemas with the comment ``# Made by `scripts/from-usage.mjs` `` are made from the environment variables of the [usage store](https://github.com/KiaraGrouwstra/usage-store) specs. Do not edit these schemas. To update them, run `nix flake update usage-store` and `nix run .#generate`.
- The other schemas are written by hand, for example the schemas of the services of [forge](https://github.com/ngi-nix/forge).

## Contribute

Each schema is `schemas/<name>.env.schema`. To keep the schemas easy to use by other tools, the checks accept a part of @env-spec only:

- a header that ends with `# ---`, of which the first line describes the schema
- the root decorators `@defaultRequired` and `@defaultSensitive`
- the item decorators `@type`, `@required`, `@optional`, `@sensitive`, `@public`, `@example` and `@docsUrl`
- the types `string`, `number`, `integer`, `boolean`, `port`, `url`, `email`, `ip`, `semver`, `isoDate`, `uuid`, `md5` and `enum(...)`
- static values only, no functions
- a description for each variable

After you change a schema, run `nix run .#catalog > catalog.json`. Before you send a pull request, run `nix flake check`.

## License

[Apache-2.0](LICENSE)
