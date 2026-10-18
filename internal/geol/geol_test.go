package geol

import "testing"

func TestClassify(t *testing.T) {
	cases := []struct{ descr, key, label string }{
		{"Calcaires à entroques (Aalénien-Bajocien)", "limestone", "알레니안 석회암"},
		{"Marnes et calcaires à Ostrea acuminata (Bajocien sup.)", "marl-limestone", "바조시안 이회토·석회암 교호"},
		{"Calcaires massifs à faciès \"comblanchien\" (Bathonien sup.)", "limestone", "바토니안 석회암"},
		{"Colluvions diverses", "scree", "붕적층·사면 퇴적물"},
		{"Alluvions récentes, argilo-limoneuses parfois graveleuses", "alluvium", "충적층"},
		{"Marnes à Exogyra virgula (Kimméridgien moyen à sup.)", "marl", "키메리지안 이회토"},
		{"Granites porphyroïdes à biotite.", "crystalline", "화성암·변성암"},
		{"Lacs, étangs, cours d'eau", "water", "수면"},
		{"Argiles à Plicatules et sables verts", "clay", "점토"},
		{"Marnes sableuses psammitiques, argiles noires et \"schistes cartons\" (Toarcien inf. et moy.).", "marl", "토아르시안 이회토"},
		{"Réseau hydrologique", "water", "수면"},
		{"Cordon dunaire littoral et dunes paraboliques actuelles (Sub-Atlantique à actuel)", "sand", "모래·사암"},
	}
	for _, c := range cases {
		if k := Classify(c.descr); k != c.key {
			t.Errorf("Classify(%q) = %s, want %s", c.descr, k, c.key)
		}
		if l := Label(c.descr); l != c.label {
			t.Errorf("Label(%q) = %s, want %s", c.descr, l, c.label)
		}
	}
}

func TestCMYKHex(t *testing.T) {
	if h := CMYKHex("0", "0", "0", "0", ""); h != "#ffffff" {
		t.Errorf("white = %s", h)
	}
	if h := CMYKHex("25", "25", "100", "0", ""); h != "#bfbf00" {
		t.Errorf("got %s", h)
	}
	if h := CMYKHex("-1", "-1", "-1", "-1", "scree"); h != "#e6dcc3" {
		t.Errorf("pattern-only unit = %s", h)
	}
	if s := Latin1("carbonat\xe9es"); s != "carbonatées" {
		t.Errorf("latin1 = %q", s)
	}
}
