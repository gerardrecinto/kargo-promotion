.PHONY: up down status test check report

up:        ## kind cluster, Argo CD, Kargo, Prometheus, Grafana, then the pipeline
	./scripts/bootstrap.sh

down:      ## delete the cluster
	kind delete cluster --name kargo-promotion

status:    ## what each stage is running and whether it verified
	python3 tools/freight_report.py

test:      ## Go tests and manifest checks, no Docker needed
	cd app && go test -race -cover ./...
	python3 -m unittest discover -s tools

check:     ## the whole gate in containers: test, build, scan (needs Docker and Dagger)
	dagger -m ci call check
