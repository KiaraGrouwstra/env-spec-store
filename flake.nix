{
  description = "A central store of env-spec files of programs";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    usage-store = {
      url = "github:KiaraGrouwstra/usage-store";
      inputs.nixpkgs.follows = "nixpkgs";
    };
  };

  outputs =
    {
      self,
      nixpkgs,
      usage-store,
    }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
      url = "https://kiaragrouwstra.github.io/env-spec-store";
    in
    {
      packages = forAllSystems (
        pkgs:
        let
          inherit (pkgs.stdenv.hostPlatform) system;
          # The parser of env-spec files of varlock. It has no dependencies.
          parser = pkgs.fetchzip {
            url = "https://registry.npmjs.org/@env-spec/parser/-/parser-0.6.3.tgz";
            hash = "sha256-yJ584CdBLh+Wj4F8CyQ1H8Z8X0q+qYzje+ucyesC89U=";
          };
        in
        {
          default = self.packages.${system}.generate;
          # Write the env-spec files of the usage specs of usage-store.
          generate = pkgs.writeShellApplication {
            name = "generate";
            runtimeInputs = with pkgs; [
              coreutils
              gnugrep
              jq
              nodejs
              usage
            ];
            runtimeEnv.FROM_USAGE = ./scripts/from-usage.mjs;
            text = ''
              set -- "''${1:-${usage-store}/specs}" "''${2:-schemas}"
              ${builtins.readFile ./scripts/generate.sh}
            '';
          };
          # Check the env-spec files, and write their catalog.
          catalog = pkgs.writeShellApplication {
            name = "catalog";
            runtimeInputs = [ pkgs.nodejs ];
            text = ''
              node ${./scripts/check.mjs} ${parser}/dist/index.mjs ${url}/schemas "''${1:-schemas}"/*.env.schema
            '';
          };
          site = pkgs.runCommand "env-spec-store-site" { } ''
            mkdir -p $out/schemas
            cp ${./schemas}/*.env.schema $out/schemas/
            ${pkgs.lib.getExe self.packages.${system}.catalog} ${./schemas} > $out/catalog.json
            # GitHub Pages does not list directories, so each directory gets an index.
            for dir in $out $out/schemas; do
              {
                echo '<!doctype html><meta charset="utf-8"><title>env-spec store</title>'
                echo "<h1>env-spec store: ''${dir#$out}/</h1><ul>"
                for path in "$dir"/*; do
                  file=$(basename "$path")
                  [ "$file" = index.html ] && continue
                  [ -d "$path" ] && file="$file/"
                  echo "<li><a href=\"$file\">$file</a></li>"
                done
                echo '</ul><p><a href="https://github.com/KiaraGrouwstra/env-spec-store">Source</a></p>'
              } > "$dir/index.html"
            done
          '';
        }
      );

      checks = forAllSystems (
        pkgs:
        let
          inherit (pkgs.stdenv.hostPlatform) system;
        in
        {
          # The files that usage-store specs make are the same as the files here.
          generated = pkgs.runCommand "generated" { nativeBuildInputs = [ pkgs.diffutils ]; } ''
            cp -r ${./schemas} schemas
            chmod -R u+w schemas
            ${pkgs.lib.getExe self.packages.${system}.generate} ${usage-store}/specs schemas
            diff -ru ${./schemas} schemas || { echo "Run: nix run .#generate"; exit 1; }
            touch $out
          '';
          catalog =
            pkgs.runCommand "catalog"
              {
                nativeBuildInputs = [
                  pkgs.diffutils
                  pkgs.jq
                ];
              }
              ''
                jq --sort-keys . ${./catalog.json} > committed
                jq --sort-keys . ${self.packages.${system}.site}/catalog.json > generated
                diff -u committed generated || { echo "Run: nix run .#catalog > catalog.json"; exit 1; }
                touch $out
              '';
          format =
            pkgs.runCommand "format"
              {
                nativeBuildInputs = [
                  pkgs.nixfmt
                  pkgs.prettier
                  pkgs.shellcheck
                ];
              }
              ''
                nixfmt --check ${./flake.nix}
                prettier --check ${./scripts}/*.mjs
                shellcheck --shell=bash ${./scripts}/*.sh
                touch $out
              '';
        }
      );

      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = with pkgs; [
            jq
            nixfmt
            nodejs
            prettier
            shellcheck
            usage
          ];
        };
      });

      formatter = forAllSystems (pkgs: pkgs.nixfmt);
    };
}
