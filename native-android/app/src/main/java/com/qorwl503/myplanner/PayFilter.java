package com.qorwl503.myplanner;

import java.util.regex.Pattern;

/**
 * 어떤 알림을 서버로 보낼지 폰 안에서 먼저 고른다. 여기서 걸러진 알림은 폰 밖으로 나가지 않는다.
 * 보낸 뒤에도 서버(mcp-server/src/pay.js·trade.js·cash.js)가 한 번 더 거른다.
 */
final class PayFilter {
    static final Pattern MONEY = Pattern.compile("\\d\\s*원|[₩$€¥£]\\s*\\d|(?:USD|EUR|JPY|GBP|CNY)\\s*\\d|\\d\\s*(?:USD|EUR|JPY|GBP|CNY)|금액\\s*[:：]?\\s*\\d");
    static final Pattern PAID = Pattern.compile("결제|승인|사용|취소|환불");
    static final Pattern PRIVATE = Pattern.compile("인증|비밀번호|보안 ?코드|(?<![A-Za-z])OTP(?![A-Za-z])|verification|passcode|\\(광고\\)|\\[광고\\]", Pattern.CASE_INSENSITIVE);
    static final Pattern PAY_APP = Pattern.compile("카드|페이(?!스|지)|뱅크|은행|토스|월렛|모니모|\\bpay|pay\\b|payco|wallet|\\bbank", Pattern.CASE_INSENSITIVE);
    static final Pattern CARD_SENDER = Pattern.compile("^\\s*\\[?(?:(?:신한|KB|국민|KB국민|삼성|현대|롯데|우리|하나|NH|농협|NH농협|BC|비씨|씨티|IBK|기업|IBK기업)\\s*(?:카드|은행|Pay|페이)|카카오\\s*(?:페이|뱅크)|토스(?:뱅크|페이)?|케이뱅크|네이버\\s*페이|PAYCO|페이코)", Pattern.CASE_INSENSITIVE);
    static final Pattern BROKER = Pattern.compile("증권|한국투자|키움|영웅문|M-?STOCK", Pattern.CASE_INSENSITIVE);
    static final Pattern TRADE = Pattern.compile("체결|모으기");
    static final Pattern CASH_FROM = Pattern.compile("미래에셋|M-?STOCK", Pattern.CASE_INSENSITIVE);
    static final Pattern CASH = Pattern.compile("입금|출금|이체");

    static final int APP = 0, CHAT = 1, SMS = 2;

    private PayFilter() {}

    static boolean shouldSend(int kind, String label, String title, String text) {
        String all = title + "\n" + text;
        if (PRIVATE.matcher(all).find()) return false;
        // 보낸 곳: 카카오톡은 방 이름, 앱은 앱 이름. 문자는 번호만 보여서 체결·입출금은 받지 않는다
        String from = kind == CHAT ? title : kind == APP ? label : "";
        if (BROKER.matcher(from).find()) {
            if (TRADE.matcher(all).find()) return true;
            return CASH_FROM.matcher(from).find() && CASH.matcher(all).find() && all.contains("잔액");
        }
        if (!MONEY.matcher(all).find() || !PAID.matcher(all).find()) return false;
        // 카카오톡은 카드사가 보낸 방만, 문자는 카드사 이름과 승인·취소가 있을 때만 — 개인 대화가 나가지 않게
        if (kind == CHAT) return CARD_SENDER.matcher(title).find();
        if (kind == SMS) return (all.contains("승인") || all.contains("[Web발신]") && all.contains("취소")) && PAY_APP.matcher(all).find();
        if (label.equals("네이버")) return title.replace(" ", "").contains("네이버페이");   // 네이버페이 결제는 네이버 앱이 알린다
        return PAY_APP.matcher(label).find();
    }

    /** 서버가 읽는 모양: 앱 이름, 제목, 내용을 한 줄씩 */
    static String body(String label, String title, String text) {
        StringBuilder b = new StringBuilder(label);
        if (!title.isEmpty() && !title.equals(label)) b.append('\n').append(title);
        if (!text.isEmpty() && !text.equals(title)) b.append('\n').append(text);
        return b.length() > 1800 ? b.substring(0, 1800) : b.toString();
    }
}
