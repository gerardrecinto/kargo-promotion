import copy
import os
import unittest

import check_kargo_manifests as c

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


class Checks(unittest.TestCase):
    def setUp(self):
        self.docs = c.load(ROOT)

    def stage(self, name):
        return next(d for d in c.by_kind(self.docs, "Stage") if d["metadata"]["name"] == name)

    def test_repo_manifests_are_clean(self):
        self.assertEqual(c.check(self.docs), [])

    def test_unknown_upstream_stage(self):
        self.stage("staging")["spec"]["requestedFreight"][0]["sources"]["stages"] = ["qa"]
        self.assertTrue(any("unknown upstream stage qa" in e for e in c.check(self.docs)))

    def test_prod_auto_promotion_rejected(self):
        cfg = c.by_kind(self.docs, "ProjectConfig")[0]
        for p in cfg["spec"]["promotionPolicies"]:
            if p["stageSelector"]["name"] == "prod":
                p["autoPromotionEnabled"] = True
        self.assertTrue(any("prod must not auto-promote" in e for e in c.check(self.docs)))

    def test_missing_verification_arg(self):
        self.stage("dev")["spec"]["verification"]["args"] = []
        self.assertTrue(any("uses args ['stage']" in e for e in c.check(self.docs)))

    def test_unknown_template(self):
        self.stage("dev")["spec"]["verification"]["analysisTemplates"] = [{"name": "nope"}]
        self.assertTrue(any("unknown AnalysisTemplate nope" in e for e in c.check(self.docs)))

    def test_commit_without_push(self):
        t = c.by_kind(self.docs, "PromotionTask")[0]
        t["spec"]["steps"] = [x for x in t["spec"]["steps"] if x.get("uses") != "git-push"]
        self.assertTrue(any("no git-push" in e for e in c.check(self.docs)))

    def test_unauthorized_appset(self):
        a = c.by_kind(self.docs, "ApplicationSet")[0]
        a["spec"]["template"]["metadata"]["annotations"]["kargo.akuity.io/authorized-stage"] = "other:{{stage}}"
        self.assertTrue(any("authorized-stage" in e for e in c.check(self.docs)))


if __name__ == "__main__":
    unittest.main()
