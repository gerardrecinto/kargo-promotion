#!/usr/bin/env python3
"""Cross-checks the Kargo and Argo CD manifests before they reach a cluster.

kubeconform cannot validate Kargo CRDs offline, and a typo in a stage name only
shows up as a promotion that never starts. This catches the typos that hurt:
unknown warehouse or upstream stage, missing AnalysisTemplate or arg, prod with
auto-promotion on, and Argo CD apps not authorized for their Kargo stage.
"""
import glob
import os
import re
import sys

import yaml


def load(root):
    docs = []
    for path in sorted(glob.glob(os.path.join(root, "kargo", "*.yaml")) + glob.glob(os.path.join(root, "argocd", "*.yaml"))):
        with open(path) as f:
            docs += [d for d in yaml.safe_load_all(f) if d]
    return docs


def by_kind(docs, kind):
    return [d for d in docs if d.get("kind") == kind]


def check(docs):
    errs = []
    warehouses = {d["metadata"]["name"] for d in by_kind(docs, "Warehouse")}
    stages = {d["metadata"]["name"]: d for d in by_kind(docs, "Stage")}
    templates = {d["metadata"]["name"]: d for d in by_kind(docs, "AnalysisTemplate")}
    tasks = {d["metadata"]["name"] for d in by_kind(docs, "PromotionTask")}

    for t in by_kind(docs, "PromotionTask"):
        uses = [x["uses"] for x in t["spec"]["steps"] if "uses" in x]
        if "git-commit" in uses and "git-push" not in uses[uses.index("git-commit"):]:
            errs.append(f"PromotionTask {t['metadata']['name']}: git-commit with no git-push after it, argocd-update would wait forever")

    for name, st in stages.items():
        spec = st["spec"]
        for req in spec.get("requestedFreight", []):
            origin = req["origin"]["name"]
            if origin not in warehouses:
                errs.append(f"stage {name}: unknown warehouse {origin}")
            for up in req.get("sources", {}).get("stages", []):
                if up not in stages:
                    errs.append(f"stage {name}: unknown upstream stage {up}")
        for step in spec.get("promotionTemplate", {}).get("spec", {}).get("steps", []):
            if "task" in step and step["task"]["name"] not in tasks:
                errs.append(f"stage {name}: unknown PromotionTask {step['task']['name']}")
        ver = spec.get("verification")
        if not ver:
            errs.append(f"stage {name}: no verification, freight can never be marked verified")
            continue
        passed = {a["name"] for a in ver.get("args", [])}
        for t in ver.get("analysisTemplates", []):
            tpl = templates.get(t["name"])
            if not tpl:
                errs.append(f"stage {name}: unknown AnalysisTemplate {t['name']}")
                continue
            declared = {a["name"] for a in tpl["spec"].get("args", [])}
            if passed - declared:
                errs.append(f"stage {name}: args {sorted(passed - declared)} not declared by {t['name']}")
            used = set(re.findall(r"\{\{\s*args\.(\w+)\s*\}\}", yaml.safe_dump(tpl["spec"])))
            if used - passed:
                errs.append(f"stage {name}: template {t['name']} uses args {sorted(used - passed)} the stage does not pass")

    for cfg in by_kind(docs, "ProjectConfig"):
        for pol in cfg["spec"].get("promotionPolicies", []):
            sel = pol["stageSelector"].get("name")
            if sel and sel not in stages:
                errs.append(f"ProjectConfig: policy for unknown stage {sel}")
            if sel == "prod" and pol.get("autoPromotionEnabled"):
                errs.append("ProjectConfig: prod must not auto-promote")

    for appset in by_kind(docs, "ApplicationSet"):
        project = next((d["metadata"]["name"] for d in by_kind(docs, "Project")), None)
        for g in appset["spec"]["generators"]:
            for el in g.get("list", {}).get("elements", []):
                if el["stage"] not in stages:
                    errs.append(f"ApplicationSet: stage {el['stage']} has no Kargo Stage")
        ann = appset["spec"]["template"]["metadata"].get("annotations", {}).get("kargo.akuity.io/authorized-stage", "")
        if project and not ann.startswith(project + ":"):
            errs.append(f"ApplicationSet: authorized-stage annotation {ann!r} does not name project {project}")
    return errs


if __name__ == "__main__":
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    problems = check(load(root))
    for p in problems:
        print("FAIL", p)
    if problems:
        sys.exit(1)
    print("kargo manifests ok")
