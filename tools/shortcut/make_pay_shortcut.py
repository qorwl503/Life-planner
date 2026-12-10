"""⚡ '결제 기록' 단축어 파일을 만든다 (서명 전 원본).

동작: 스크린샷 찍기 → 이미지에서 텍스트 추출(기기 안) → 서버로 POST {text} → 알림.
사람마다 다른 주소(전용 토큰)는 파일에 넣지 않는다. 단축어를 추가할 때 '가져오기 질문'으로
한 번 붙여넣는다 — 그래서 이 파일은 모두에게 같고, 공개해도 아무 비밀이 없다.
서명은 GitHub 의 맥 빌드 서버에서 `shortcuts sign --mode anyone` 으로 한다 (.github/workflows/shortcut.yml).
"""
import plistlib, sys, uuid

A, B, C = (str(uuid.uuid4()).upper() for _ in range(3))

def out(uid, name):
    return {"OutputUUID": uid, "Type": "ActionOutput", "OutputName": name}

def token_str(uid, name):
    return {"Value": {"string": "￼", "attachmentsByRange": {"{0, 1}": out(uid, name)}},
            "WFSerializationType": "WFTextTokenString"}

def plain(s):
    return {"Value": {"string": s, "attachmentsByRange": {}}, "WFSerializationType": "WFTextTokenString"}

actions = [
    {"WFWorkflowActionIdentifier": "is.workflow.actions.takescreenshot",
     "WFWorkflowActionParameters": {"UUID": A}},
    {"WFWorkflowActionIdentifier": "is.workflow.actions.extracttextfromimage",
     "WFWorkflowActionParameters": {"UUID": B,
        "WFImage": {"Value": out(A, "스크린샷"), "WFSerializationType": "WFTextTokenAttachment"}}},
    {"WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl",
     "WFWorkflowActionParameters": {"UUID": C, "WFURL": "",
        "WFHTTPMethod": "POST", "WFHTTPBodyType": "JSON", "ShowHeaders": False,
        "WFJSONValues": {"Value": {"WFDictionaryFieldValueItems": [
            {"WFItemType": 0, "WFKey": plain("text"), "WFValue": token_str(B, "이미지에서 추출한 텍스트")}]},
            "WFSerializationType": "WFDictionaryFieldValue"}}},
    {"WFWorkflowActionIdentifier": "is.workflow.actions.notification",
     "WFWorkflowActionParameters": {"WFNotificationActionTitle": "MyPlanner",
        "WFNotificationActionBody": "💳 결제 알림을 보냈어요", "WFNotificationActionSound": False}},
]

wf = {
    "WFWorkflowMinimumClientVersion": 900,
    "WFWorkflowMinimumClientVersionString": "900",
    "WFWorkflowClientVersion": "2302.0.4",
    "WFWorkflowIcon": {"WFWorkflowIconStartColor": 4282601983, "WFWorkflowIconGlyphNumber": 59511},
    "WFWorkflowTypes": [],
    "WFWorkflowInputContentItemClasses": [],
    "WFWorkflowHasShortcutInputVariables": False,
    "WFWorkflowImportQuestions": [{
        "ActionIndex": 2, "Category": "Parameter", "ParameterKey": "WFURL", "DefaultValue": "",
        "Text": "MyPlanner 앱에서 복사한 주소를 여기에 붙여넣으세요 (길게 눌러 붙여넣기)",
    }],
    "WFWorkflowActions": actions,
}

with open(sys.argv[1] if len(sys.argv) > 1 else "pay-unsigned.shortcut", "wb") as f:
    plistlib.dump(wf, f, fmt=plistlib.FMT_BINARY)
print("ok")
