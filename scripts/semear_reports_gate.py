#!/usr/bin/env python3
"""Read-only release guard for reports/. No automatic public approval.
Inventory: python semear_reports_gate.py inventory STAGING
Verify:    python semear_reports_gate.py verify STAGING APPROVED_JSON
APPROVED_JSON: {"reports/name.md": "sha256..."}; explicit reviewed bytes only.
Empty object means no reports are authorized. Exit 1 on any mismatch.
"""
import argparse, hashlib, json, re, sys, tempfile, unittest
from pathlib import Path


def inventory(root):
    root = Path(root)
    if not root.is_dir() or root.is_symlink():
        raise ValueError('staging must be a real directory')
    result = {}
    for directory in root.iterdir():
        if directory.name.casefold() != 'reports':
            continue
        if directory.name != 'reports' or directory.is_symlink() or not directory.is_dir():
            raise ValueError('unexpected reports path')
        for p in sorted(directory.rglob('*')):
            if p.is_symlink() or getattr(p, 'is_junction', lambda: False)():
                raise ValueError('link/junction in reports: '+str(p.relative_to(root)))
            if p.is_dir():
                continue
            if not p.is_file():
                raise ValueError('not a regular file')
            key = p.relative_to(root).as_posix()
            if any(k.casefold() == key.casefold() for k in result):
                raise ValueError('case-insensitive duplicate path')
            with p.open('rb') as f:
                digest = hashlib.file_digest(f, 'sha256').hexdigest()
            result[key] = digest
    return result


def validate(actual, approved):
    if not isinstance(approved, dict):
        raise ValueError('approval must be a JSON object')
    for k,v in approved.items():
        if not isinstance(k,str) or not k.startswith('reports/') or any(s in ('','.','..') for s in k.split('/')) or '\\' in k or not isinstance(v,str) or not re.fullmatch('[a-f0-9]{64}',v):
            raise ValueError('invalid approved path or digest')
    return {'unexpected': sorted(actual.keys()-approved.keys()),
            'missing': sorted(approved.keys()-actual.keys()),
            'changed': sorted(k for k in actual.keys() & approved.keys() if actual[k]!=approved[k])}


def unique_pairs(pairs):
    obj = {}
    for k,v in pairs:
        if k in obj:
            raise ValueError('duplicate JSON key')
        obj[k]=v
    return obj


class Test(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name); (self.root/'reports').mkdir()
        self.p=self.root/'reports'/'a.md'; self.p.write_text('example', encoding='utf-8')
    def test_exact(self):
        a=inventory(self.root); self.assertFalse(any(validate(a,a).values()))
    def test_default_deny(self):
        self.assertEqual(validate(inventory(self.root),{})['unexpected'],['reports/a.md'])
    def test_changed(self):
        a=inventory(self.root); self.p.write_text('changed'); self.assertEqual(validate(inventory(self.root),a)['changed'],['reports/a.md'])
    def test_missing(self):
        a=inventory(self.root); self.p.unlink(); self.assertEqual(validate(inventory(self.root),a)['missing'],['reports/a.md'])
    def test_nested_non_md(self):
        (self.root/'reports'/'raw.csv').write_text('a'); self.assertIn('reports/raw.csv',inventory(self.root))
    def test_bad_path(self):
        with self.assertRaises(ValueError): validate({}, {'reports/../x':'a'*64})
    def test_duplicate_json(self):
        with self.assertRaises(ValueError): json.loads('{"x":1,"x":2}',object_pairs_hook=unique_pairs)
    def test_empty(self):
        self.p.unlink(); self.assertFalse(any(validate(inventory(self.root),{}).values()))
    def test_symlink(self):
        link=self.root/'reports'/'link'; link.symlink_to(self.p)
        with self.assertRaises(ValueError): inventory(self.root)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['inventory','verify','self-test']); parser.add_argument('staging',nargs='?'); parser.add_argument('approved',nargs='?')
    args=parser.parse_args()
    if args.mode=='self-test':
        return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Test)).wasSuccessful() else 1
    if not args.staging or (args.mode=='verify' and not args.approved): parser.error('staging and, for verify, approved JSON required')
    try:
        actual=inventory(args.staging)
        if args.mode=='inventory':
            print(json.dumps(actual,indent=2,ensure_ascii=True)); return 0
        approved=json.loads(Path(args.approved).read_text(encoding='utf-8-sig'),object_pairs_hook=unique_pairs)
        diff=validate(actual,approved); passed=not any(diff.values())
        print(json.dumps({'pass':passed,'count':len(actual),**diff},indent=2,ensure_ascii=True)); return 0 if passed else 1
    except (OSError,ValueError) as e:
        print('ERROR: '+str(e),file=sys.stderr); return 2

if __name__=='__main__': sys.exit(main())
