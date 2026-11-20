package aoc

import "testing"

func rec(app, denom string) map[string]string {
	return map[string]string{"app": app, "denom": denom, "type_prod": "Vins", "insee": "21295", "nomcom": "GEVREY-CHAMBERTIN"}
}

func TestClassify(t *testing.T) {
	cases := []struct {
		app, denom              string
		id, name, grade, kind   string
		village, parent, climat string
		drawn                   bool
	}{
		{"Chambertin", "", "chambertin", "Chambertin", "grand", "app", "Gevrey-Chambertin", "", "", true},
		{"Corton", "Corton Les Bressandes", "corton-les-bressandes", "Corton Les Bressandes", "grand", "denom", "Aloxe-Corton", "corton", "Les Bressandes", true},
		{"Chablis Grand Cru", "Chablis Grand Cru Les Clos", "chablis-grand-cru-les-clos", "Les Clos", "grand", "denom", "Chablis", "chablis-grand-cru", "Les Clos", true},
		{"Gevrey-Chambertin", "Gevrey-Chambertin premier cru Clos Saint-Jacques", "gevrey-chambertin-premier-cru-clos-saint-jacques", "Clos Saint-Jacques", "premier", "denom", "Gevrey-Chambertin", "gevrey-chambertin-premier-cru", "Clos Saint-Jacques", true},
		{"Gevrey-Chambertin", "Gevrey-Chambertin premier cru", "gevrey-chambertin-premier-cru", "Gevrey-Chambertin 1er Cru", "premier", "aggregate", "Gevrey-Chambertin", "", "", true},
		{"Mercurey", "Mercurey Premier Cru Clos des Montaigus", "mercurey-premier-cru-clos-des-montaigus", "Clos des Montaigus", "premier", "denom", "Mercurey", "mercurey-premier-cru", "Clos des Montaigus", true},
		{"Gevrey-Chambertin", "", "gevrey-chambertin", "Gevrey-Chambertin", "village", "app", "Gevrey-Chambertin", "", "", true},
		{"Auxey-Duresses", "Auxey-Duresses ou Auxey-Duresses Côte de Beaune", "auxey-duresses", "Auxey-Duresses", "village", "app", "Auxey-Duresses", "", "", true},
		{"Pouilly-Fuissé", "Pouilly-Fuissé complété par une dénomination de climat", "pouilly-fuisse-complete-par-une-denomination-de-climat", "Pouilly-Fuissé complété par une dénomination de climat", "village", "denom", "Pouilly-Fuissé", "pouilly-fuisse", "", false},
		{"Bourgogne", "Bourgogne Hautes Côtes de Nuits", "bourgogne-hautes-cotes-de-nuits", "Bourgogne Hautes Côtes de Nuits", "regional", "denom", "", "bourgogne", "", true},
		{"Mâcon", "Mâcon Lugny - rouge exclusif", "macon-lugny-rouge-exclusif", "Mâcon Lugny - rouge exclusif", "regional", "denom", "", "macon", "", false},
		{"Crémant de Bourgogne", "Crémant de Bourgogne", "cremant-de-bourgogne", "Crémant de Bourgogne", "regional", "app", "", "", "", false},
		{"Clos de Vougeot ou Clos Vougeot", "", "clos-de-vougeot", "Clos de Vougeot", "grand", "app", "Vougeot", "", "", true},
	}
	for _, c := range cases {
		e := Classify(rec(c.app, c.denom))
		got := []string{e.ID, e.Name, e.GradeKey, e.Kind, e.Village, e.Parent, e.Climat}
		want := []string{c.id, c.name, c.grade, c.kind, c.village, c.parent, c.climat}
		for i := range got {
			if got[i] != want[i] {
				t.Errorf("%s / %s: field %d = %q, want %q", c.app, c.denom, i, got[i], want[i])
			}
		}
		if e.Drawn != c.drawn {
			t.Errorf("%s / %s: drawn = %v", c.app, c.denom, e.Drawn)
		}
	}
	if e := Classify(rec("Clos de Vougeot ou Clos Vougeot", "")); len(e.Aliases) != 1 || e.Aliases[0] != "Clos Vougeot" {
		t.Errorf("aliases = %v", e.Aliases)
	}
}

func TestKeep(t *testing.T) {
	if !Keep(rec("Chambertin", "")) {
		t.Error("chambertin dropped")
	}
	beaujolais := rec("Juliénas", "")
	beaujolais["insee"] = "71097"
	if Keep(beaujolais) {
		t.Error("beaujolais cru kept")
	}
	jura := rec("Crémant de Bourgogne", "")
	jura["insee"] = "69001"
	if Keep(jura) {
		t.Error("rhône commune kept")
	}
}

func TestKeepLadoixWithoutCurrentCommuneCode(t *testing.T) {
	for _, c := range []struct {
		app, current, historical, want string
		keep                           bool
	}{
		{"Ladoix", "", "21368", "21368", true},
		{"Ladoix", "", "21606", "21606", true},
		{"Ladoix", "", "21295", "", false},
		{"Ladoix", "69001", "21606", "69001", false},
		{"Ladoix", "", "", "", false},
		{"Chambertin", "", "21606", "", false},
	} {
		row := rec(c.app, c.app)
		row["insee"], row["insee2011"] = c.current, c.historical
		if got := BurgundyCommuneCode(row); got != c.want || Keep(row) != c.keep {
			t.Errorf("%s (%q, %q): code %q, keep %v; want %q, %v", c.app, c.current, c.historical, got, Keep(row), c.want, c.keep)
		}
	}
}

func TestGroupMergesCommunes(t *testing.T) {
	a := rec("Charlemagne", "")
	b := rec("Charlemagne", "")
	b["nomcom"] = "PERNAND-VERGELESSES"
	entries, idx := Group([]map[string]string{a, b})
	if len(entries) != 1 || idx[0] != 0 || idx[1] != 0 || len(entries[0].Communes) != 2 {
		t.Fatalf("entries %+v idx %v", entries, idx)
	}
}

func TestFold(t *testing.T) {
	if Fold("Romanée-Saint-Vivant Échezeaux Œuvre") != "romanee-saint-vivant echezeaux oeuvre" {
		t.Error(Fold("Romanée-Saint-Vivant Échezeaux Œuvre"))
	}
}
