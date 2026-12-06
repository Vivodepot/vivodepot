# Vivodepot: alle Prüfschichten mit einem Befehl.
#
#   make                alle Schichten nacheinander (dasselbe wie `make test`)
#   make unit           Schicht 1: Node-Proben (npm test)
#   make e2e            Schicht 2: Browser-Reisen und axe (npm run test:e2e)
#   make konformitaet   Schicht 3: Konformitätsproben (npm run test:konformitaet)
#   make help           diese Übersicht
#
# Die Schichten laufen immer nacheinander, auch unter `make -j`: jede lastet den Rechner schon selbst aus
# (tools/lib/test-parallel.js). Nach einer roten Schicht hält `make` an; `make -k` fährt die übrigen trotzdem.
#
# Voraussetzungen: Node.js (package.json, engines) und für manche Proben pdftotext, pdfinfo (poppler) und xmllint.
# Die Entwicklungsabhängigkeiten und die Playwright-Browser holt das Makefile selbst.

NPM ?= npm
NPX ?= npx

# Die versteckte Sperrdatei schreibt npm bei jeder Installation; sie ist der Stand von node_modules.
INSTALLIERT := node_modules/.package-lock.json

.DEFAULT_GOAL := test
.NOTPARALLEL:
.PHONY: test unit e2e konformitaet deps browsers help

test: unit e2e konformitaet

unit: deps
	$(NPM) test

e2e: deps browsers
	$(NPM) run test:e2e

konformitaet: deps browsers
	$(NPM) run test:konformitaet

# Installiert nur, wenn sich package-lock.json seit der letzten Installation geändert hat.
deps: $(INSTALLIERT)

$(INSTALLIERT): package-lock.json
	$(NPM) ci
	@touch $@

# Chromium für die Reisen; Firefox und WebKit für die Proben, die einen dieser Browser selbst starten.
# Sind sie schon da, lädt der Befehl nichts.
browsers: deps
	$(NPX) playwright install chromium firefox webkit

help:
	@echo 'make                alle Schichten nacheinander'
	@echo 'make test           dasselbe'
	@echo 'make unit           Schicht 1: Node-Proben'
	@echo 'make e2e            Schicht 2: Browser-Reisen und axe'
	@echo 'make konformitaet   Schicht 3: Konformitaetsproben'
	@echo 'make deps           Entwicklungsabhaengigkeiten installieren (npm ci)'
	@echo 'make browsers       Playwright-Browser installieren'
