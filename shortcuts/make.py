# 단축어 파일 만들기. 주소는 넣지 않는다 — 추가할 때 본인이 붙여넣는다.
import plistlib, uuid
def tok(kind, **k): return {'Value': {'string': '\ufffc', 'attachmentsByRange': {'{0, 1}': {'Type': kind, **k}}}, 'WFSerializationType': 'WFTextTokenString'}
def txt(s): return {'Value': {'string': s}, 'WFSerializationType': 'WFTextTokenString'}
def pay():
    u = str(uuid.uuid4()).upper()
    return {
        'WFWorkflowClientVersion': '2605.0.5', 'WFWorkflowMinimumClientVersion': 900, 'WFWorkflowMinimumClientVersionString': '900',
        'WFWorkflowIcon': {'WFWorkflowIconStartColor': 4274264319, 'WFWorkflowIconGlyphNumber': 59771},
        'WFWorkflowTypes': [], 'WFWorkflowOutputContentItemClasses': [], 'WFWorkflowHasShortcutInputVariables': True,
        'WFWorkflowInputContentItemClasses': ['WFStringContentItem', 'WFRichTextContentItem', 'WFGenericFileContentItem'],
        'WFWorkflowImportQuestions': [{'ActionIndex': 0, 'Category': 'Parameter', 'ParameterKey': 'WFTextActionText', 'DefaultValue': '', 'Text': 'MyPlanner에서 복사한 주소를 붙여넣으세요'}],
        'WFWorkflowActions': [
            {'WFWorkflowActionIdentifier': 'is.workflow.actions.gettext', 'WFWorkflowActionParameters': {'UUID': u, 'WFTextActionText': ''}},
            {'WFWorkflowActionIdentifier': 'is.workflow.actions.downloadurl', 'WFWorkflowActionParameters': {
                'UUID': str(uuid.uuid4()).upper(), 'WFURL': tok('ActionOutput', OutputUUID=u, OutputName='텍스트'),
                'WFHTTPMethod': 'POST', 'WFHTTPBodyType': 'JSON',
                'WFJSONValues': {'Value': {'WFDictionaryFieldValueItems': [
                    {'WFItemType': 0, 'WFKey': txt('text'), 'WFValue': tok('ExtensionInput')},
                    {'WFItemType': 0, 'WFKey': txt('src'), 'WFValue': txt('noti')}]}, 'WFSerializationType': 'WFDictionaryFieldValue'}}},
        ]}
plistlib.dump(pay(), open('pay.shortcut', 'wb'), fmt=plistlib.FMT_BINARY)
