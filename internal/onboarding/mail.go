package onboarding

import (
	"cmp"
	"fmt"
	"html"
	"strings"
	"time"

	"winemap/internal/billing"
	"winemap/internal/contact"
)

// Kinds of spooled mail. The table in deploy/terraform/contact_notify/handler.py
// picks the recipient by kind.
const (
	kindWelcome      = "onboarding_welcome"
	kindCreated      = "onboarding"
	kindEdited       = "onboarding_edit"
	kindSubscription = "subscription"
)

const (
	siteURL      = "https://winegis.com"
	supportEmail = "support@winegis.com"
)

func (t Tenant) path() string    { return "/w/" + t.Slug }
func (t Tenant) liveURL() string { return siteURL + t.path() }

func (t Tenant) editURL() string {
	url := siteURL + "/business/onboarding?token=" + t.ManageToken
	if t.Lang != "en" {
		url += "&lang=" + t.Lang
	}
	return url
}

func (t Tenant) embedSnippet() string {
	return fmt.Sprintf(`<iframe src="%s?embed=1" title="%s" width="100%%" height="640" style="border:0" loading="lazy" allowfullscreen></iframe>`,
		t.liveURL(), html.EscapeString(t.Name))
}

// customerMail goes to the customer. Everything else is a contact.Message and
// goes to the operator.
type customerMail struct {
	Time    time.Time `json:"time"`
	Kind    string    `json:"kind"`
	To      string    `json:"to"`
	Subject string    `json:"subject"`
	Message string    `json:"message"`
}

// welcomeText takes the name, live URL, embed snippet and private edit link.
var welcomeText = map[string]struct{ subject, body string }{
	"en": {"Your WineGIS map is live: %s", `Hello,

Thank you for subscribing to WineGIS. The map for %[1]s is live now:
%[2]s

To put it on your website, paste this code into the page:
%[3]s

The map appears only on the domains you entered in the setup form. You can add or change them at any time with your private edit link:
%[4]s

Anyone with this link can change your details, so please keep it to yourself.

What happens next: we add your parcels and branding within 48 hours. The address and the embed code stay the same, so there is nothing to replace on your website.

Questions, or a different address for your map? Reply to this email or write to ` + supportEmail + `.

WineGIS
`},
	"ko": {"WineGIS 지도가 공개되었습니다: %s", `안녕하세요.

WineGIS를 구독해 주셔서 감사합니다. %[1]s 지도가 지금 공개되어 있습니다.
%[2]s

웹사이트에 넣으려면 아래 코드를 페이지에 붙여 넣으세요.
%[3]s

지도는 설정 양식에 입력한 도메인에서만 표시됩니다. 도메인과 다른 정보는 아래 비공개 수정 링크에서 언제든 바꿀 수 있습니다.
%[4]s

이 링크가 있으면 누구나 정보를 바꿀 수 있으니 다른 사람에게 공유하지 마세요.

다음 단계: 48시간 이내에 밭 위치와 브랜딩을 맞춤으로 적용해 드립니다. 주소와 삽입 코드는 그대로이므로 웹사이트에서 바꿀 것은 없습니다.

궁금한 점이 있거나 지도 주소를 바꾸고 싶으면 이 메일에 답장하거나 ` + supportEmail + `으로 보내 주세요.

WineGIS
`},
	"fr": {"Votre carte WineGIS est en ligne : %s", `Bonjour,

Merci de vous être abonné à WineGIS. La carte de %[1]s est maintenant en ligne :
%[2]s

Pour l’ajouter à votre site web, collez ce code dans la page :
%[3]s

La carte s’affiche uniquement sur les domaines indiqués dans le formulaire de configuration. Vous pouvez en ajouter ou les modifier à tout moment avec votre lien de modification privé :
%[4]s

Toute personne disposant de ce lien peut modifier vos informations : ne le partagez pas.

La suite : nous ajoutons vos parcelles et votre identité visuelle sous 48 heures. L’adresse et le code d’intégration restent les mêmes, vous n’avez donc rien à remplacer sur votre site.

Une question, ou une autre adresse pour votre carte ? Répondez à cet e-mail ou écrivez à ` + supportEmail + `.

WineGIS
`},
	"it": {"La tua mappa WineGIS è online: %s", `Ciao,

grazie per esserti abbonato a WineGIS. La mappa di %[1]s è ora online:
%[2]s

Per inserirla nel tuo sito web, incolla questo codice nella pagina:
%[3]s

La mappa appare solo sui domini indicati nel modulo di configurazione. Puoi aggiungerli o modificarli in qualsiasi momento con il tuo link di modifica privato:
%[4]s

Chiunque abbia questo link può modificare i tuoi dati, quindi non condividerlo.

I prossimi passi: entro 48 ore aggiungiamo le tue parcelle e la tua identità visiva. L’indirizzo e il codice da incorporare restano gli stessi, quindi non devi sostituire nulla sul tuo sito.

Hai domande o vuoi un altro indirizzo per la mappa? Rispondi a questa e-mail o scrivi a ` + supportEmail + `.

WineGIS
`},
	"es": {"Su mapa de WineGIS ya está publicado: %s", `Hola:

Gracias por suscribirse a WineGIS. El mapa de %[1]s ya está publicado:
%[2]s

Para añadirlo a su sitio web, pegue este código en la página:
%[3]s

El mapa solo aparece en los dominios que indicó en el formulario de configuración. Puede añadirlos o cambiarlos en cualquier momento con su enlace privado de edición:
%[4]s

Cualquiera que tenga este enlace puede cambiar sus datos, así que no lo comparta.

Próximos pasos: añadimos sus parcelas y su imagen de marca en un plazo de 48 horas. La dirección y el código para insertar no cambian, así que no tendrá que sustituir nada en su sitio web.

¿Tiene preguntas o quiere otra dirección para su mapa? Responda a este correo o escriba a ` + supportEmail + `.

WineGIS
`},
	"ja": {"WineGISの地図を公開しました：%s", `こんにちは。

WineGISをご購読いただき、ありがとうございます。%[1]s の地図を公開しました。
%[2]s

ウェブサイトに掲載するには、次のコードをページに貼り付けてください。
%[3]s

地図は、設定フォームに入力したドメインでのみ表示されます。ドメインなどの情報は、次の非公開の編集リンクからいつでも変更できます。
%[4]s

このリンクを知っている人は誰でも情報を変更できるため、他の人と共有しないでください。

今後の流れ：48時間以内に、区画とブランドデザインを反映します。アドレスと埋め込みコードは変わらないため、ウェブサイト側で差し替える必要はありません。

ご質問や地図アドレスの変更をご希望の場合は、このメールに返信するか、` + supportEmail + ` までご連絡ください。

WineGIS
`},
}

func welcome(t Tenant, now time.Time) customerMail {
	text := welcomeText[t.Lang]
	return customerMail{
		Time: now, Kind: kindWelcome, To: t.Email, Subject: fmt.Sprintf(text.subject, t.Name),
		Message: fmt.Sprintf(text.body, t.Name, t.liveURL(), t.embedSnippet(), t.editURL()),
	}
}

// line is one labeled value of an operator mail. Indenting further lines keeps
// customer text from looking like a label.
func line(label, value string) string {
	return label + ": " + strings.ReplaceAll(cmp.Or(value, "(없음)"), "\n", "\n    ") + "\n"
}

func (f Fields) lines() []struct{ label, value string } {
	return []struct{ label, value string }{
		{"이름", f.Name}, {"산지", f.Region}, {"삽입 도메인", strings.Join(f.Domains, ", ")},
		{"이메일", f.Email}, {"웹사이트", f.Website}, {"요청 사항", f.Notes},
	}
}

func (t Tenant) details() string {
	var b strings.Builder
	b.WriteString(line("요금제", t.Plan))
	b.WriteString(line("상태", string(t.Status)))
	b.WriteString(line("슬러그", t.Slug))
	b.WriteString(line("공개 링크", t.liveURL()))
	b.WriteString(line("비공개 수정 링크", t.editURL()))
	b.WriteString(line("언어", t.Lang))
	b.WriteString(line("거래", t.TransactionID))
	b.WriteString(line("구독", t.SubscriptionID))
	b.WriteString(line("Paddle 고객", t.CustomerID))
	for _, f := range t.Fields.lines() {
		b.WriteString(line(f.label, f.value))
	}
	return b.String()
}

func created(t Tenant, now time.Time) contact.Message {
	return contact.Message{Time: now, Kind: kindCreated, Reply: t.Email, Page: t.path(), Message: fmt.Sprintf(
		"새 고객 페이지: %s\n\n템플릿이 공개되었습니다. 48시간 이내에 맞춤 페이지를 완성하세요.\n\n%s", t.Name, t.details())}
}

// changed lists what the customer asked for next to what was stored before.
func changed(before, after Tenant, asked Fields, now time.Time) contact.Message {
	was, is, want := before.Fields.lines(), after.Fields.lines(), asked.lines()
	var applied, requested strings.Builder
	for i, w := range want {
		change := line(w.label, cmp.Or(was[i].value, "(없음)")+" -> "+cmp.Or(w.value, "(없음)"))
		switch {
		case w.value == was[i].value:
		case w.value == is[i].value:
			applied.WriteString(change)
		default:
			requested.WriteString(change)
		}
	}
	text := "고객 정보 수정: " + after.Name + "\n"
	if applied.Len() > 0 {
		text += "\n[반영된 변경]\n" + applied.String()
	}
	if requested.Len() > 0 {
		text += "\n[맞춤 페이지라 반영하지 않은 요청. 직접 처리하세요]\n" + requested.String()
	}
	return contact.Message{Time: now, Kind: kindEdited, Reply: after.Email, Page: after.path(), Message: text + "\n[현재 정보]\n" + after.details()}
}

// subscriptionChanged reports sub as the event carried it. periodEnd is the
// last known one, which a cancellation does not carry. t is nil before setup.
func subscriptionChanged(eventType string, sub billing.Subscription, plan string, periodEnd *time.Time, t *Tenant, status Status, now time.Time) contact.Message {
	date := func(at *time.Time) string {
		if at == nil {
			return ""
		}
		return at.UTC().Format("2006-01-02 15:04 UTC")
	}
	scheduled := ""
	if c := sub.ScheduledChange; c != nil {
		scheduled = c.Action + ", " + date(&c.EffectiveAt)
	}
	name := "설정 전"
	if t != nil {
		name = t.Name
	}
	var b strings.Builder
	fmt.Fprintf(&b, "구독 이벤트: %s (%s)\n\n", eventType, name)
	b.WriteString(line("구독 상태", sub.Status))
	b.WriteString(line("요금제", plan))
	b.WriteString(line("발생 시각", date(&sub.OccurredAt)))
	b.WriteString(line("다음 결제", date(sub.NextBilledAt)))
	b.WriteString(line("결제 기간 종료", date(periodEnd)))
	b.WriteString(line("예정된 변경", scheduled))
	b.WriteString(line("구독", sub.ID))
	b.WriteString(line("Paddle 고객", sub.CustomerID))
	m := contact.Message{Time: now, Kind: kindSubscription}
	if t == nil {
		b.WriteString("\n이 구독으로 만든 고객 페이지가 아직 없습니다.\n")
	} else {
		m.Reply, m.Page = t.Email, t.path()
		b.WriteString("\n")
		b.WriteString(line("공개 링크", t.liveURL()))
		b.WriteString(line("지금 페이지 상태", string(status)))
	}
	m.Message = b.String()
	return m
}
