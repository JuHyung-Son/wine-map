package server

import "strings"

// koNames are Korean readings of the village, grand cru and regional
// names, as Korean wine books usually write them. Searchable, and shown
// beside the French name.
var koNames = map[string]string{
	// villages
	"Aloxe-Corton":            "알록스 코르통",
	"Auxey-Duresses":          "오세 뒤레스",
	"Beaune":                  "본",
	"Blagny":                  "블라니",
	"Bouzeron":                "부즈롱",
	"Chablis":                 "샤블리",
	"Chambolle-Musigny":       "샹볼 뮈지니",
	"Chassagne-Montrachet":    "샤샤뉴 몽라셰",
	"Chorey-lès-Beaune":       "쇼레 레 본",
	"Côte de Beaune":          "코트 드 본",
	"Côte de Beaune-Villages": "코트 드 본 빌라주",
	"Côte de Nuits-Villages":  "코트 드 뉘 빌라주",
	"Fixin":                   "픽생",
	"Gevrey-Chambertin":       "쥬브레 샹베르탱",
	"Givry":                   "지브리",
	"Irancy":                  "이랑시",
	"Ladoix":                  "라두아",
	"Maranges":                "마랑주",
	"Marsannay":               "마르사네",
	"Mercurey":                "메르퀴레",
	"Meursault":               "뫼르소",
	"Montagny":                "몽타니",
	"Monthélie":               "몽텔리",
	"Morey-Saint-Denis":       "모레 생 드니",
	"Nuits-Saint-Georges":     "뉘 생 조르주",
	"Pernand-Vergelesses":     "페르낭 베르즐레스",
	"Petit Chablis":           "프티 샤블리",
	"Pommard":                 "포마르",
	"Pouilly-Fuissé":          "푸이 퓌세",
	"Pouilly-Loché":           "푸이 로셰",
	"Pouilly-Vinzelles":       "푸이 뱅젤",
	"Puligny-Montrachet":      "퓔리니 몽라셰",
	"Rully":                   "뤼이",
	"Saint-Aubin":             "생 토뱅",
	"Saint-Bris":              "생 브리",
	"Saint-Romain":            "생 로맹",
	"Saint-Véran":             "생 베랑",
	"Santenay":                "상트네",
	"Savigny-lès-Beaune":      "사비니 레 본",
	"Viré-Clessé":             "비레 클레세",
	"Volnay":                  "볼네",
	"Vosne-Romanée":           "본 로마네",
	"Vougeot":                 "부조",
	"Vézelay":                 "베즐레",
	// grands crus
	"Bienvenues-Bâtard-Montrachet": "비앙브뉘 바타르 몽라셰",
	"Bonnes-Mares":                 "본 마르",
	"Bâtard-Montrachet":            "바타르 몽라셰",
	"Chablis Grand Cru":            "샤블리 그랑 크뤼",
	"Chambertin":                   "샹베르탱",
	"Chambertin-Clos de Bèze":      "샹베르탱 클로 드 베즈",
	"Chapelle-Chambertin":          "샤펠 샹베르탱",
	"Charlemagne":                  "샤를마뉴",
	"Charmes-Chambertin":           "샤름 샹베르탱",
	"Chevalier-Montrachet":         "슈발리에 몽라셰",
	"Clos Saint-Denis":             "클로 생 드니",
	"Clos de Tart":                 "클로 드 타르",
	"Clos de Vougeot":              "클로 드 부조",
	"Clos de la Roche":             "클로 드 라 로슈",
	"Clos des Lambrays":            "클로 데 랑브레",
	"Corton":                       "코르통",
	"Corton-Charlemagne":           "코르통 샤를마뉴",
	"Criots-Bâtard-Montrachet":     "크리오 바타르 몽라셰",
	"Echezeaux":                    "에셰조",
	"Grands-Echezeaux":             "그랑 에셰조",
	"Griotte-Chambertin":           "그리오트 샹베르탱",
	"La Grande Rue":                "라 그랑드 뤼",
	"La Romanée":                   "라 로마네",
	"La Tâche":                     "라 타슈",
	"Latricières-Chambertin":       "라트리시에르 샹베르탱",
	"Mazis-Chambertin":             "마지 샹베르탱",
	"Mazoyères-Chambertin":         "마주아예르 샹베르탱",
	"Montrachet":                   "몽라셰",
	"Musigny":                      "뮈지니",
	"Richebourg":                   "리슈부르",
	"Romanée-Conti":                "로마네 콩티",
	"Romanée-Saint-Vivant":         "로마네 생 비방",
	"Ruchottes-Chambertin":         "뤼쇼트 샹베르탱",
	// Chablis grand cru climats
	"Blanchot":    "블랑쇼",
	"Bougros":     "부그로",
	"Grenouilles": "그르누이",
	"Les Clos":    "레 클로",
	"Preuses":     "프뢰즈",
	"Valmur":      "발뮈르",
	"Vaudésir":    "보데지르",
	// regional
	"Bourgogne":                   "부르고뉴",
	"Bourgogne aligoté":           "부르고뉴 알리고테",
	"Bourgogne Passe-tout-grains": "부르고뉴 파스투그랭",
	"Bourgogne mousseux":          "부르고뉴 무쇠",
	"Coteaux Bourguignons":        "코토 부르기뇽",
	"Crémant de Bourgogne":        "크레망 드 부르고뉴",
	"Mâcon":                       "마콩",
}

// koName returns the Korean reading for an entry, if it has one. Chablis
// grand cru climats are only named by their climat (Les Clos also exists
// elsewhere as a premier cru).
func koName(e *Entry) string {
	if e.Climat != "" {
		if e.Village == "Chablis" && e.Grade == "grand" {
			return koNames[e.Climat]
		}
		if e.Grade == "premier" {
			return koClimats[e.Climat]
		}
		return ""
	}
	return koNames[e.Name]
}

func isHangul(r rune) bool { return r >= 0xAC00 && r <= 0xD7A3 }

func hasHangul(s string) bool {
	for _, r := range s {
		if isHangul(r) {
			return true
		}
	}
	return false
}

// koFold makes Korean spellings comparable: spaces and punctuation go,
// tense consonants become aspirated (꼬르똥 = 코르통) and close vowel
// variants merge (쥬브레 = 주브레, 몽라쉐 = 몽라셰, 뮈지니 = 뮤지니).
func koFold(s string) string {
	var b strings.Builder
	for _, r := range s {
		if !isHangul(r) {
			if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' {
				b.WriteRune(r | 0x20)
			}
			continue
		}
		i := int(r - 0xAC00)
		ini, med, fin := i/588, (i%588)/28, i%28
		switch ini {
		case 1: // ㄲ → ㅋ
			ini = 15
		case 4: // ㄸ → ㅌ
			ini = 16
		case 8: // ㅃ → ㅍ
			ini = 17
		case 13: // ㅉ → ㅊ
			ini = 14
		}
		switch med {
		case 17, 16: // ㅠ ㅟ → ㅜ
			med = 13
		case 1, 3, 7, 15, 10: // ㅐ ㅒ ㅖ ㅞ ㅙ → ㅔ
			med = 5
		}
		b.WriteRune(rune(0xAC00 + ini*588 + med*28 + fin))
	}
	return b.String()
}
