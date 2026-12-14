import Phaser from 'phaser'
import './style.css'

// Progress keeps the original key and collectible flags so existing saves remain valid.
const SAVE_KEY = 'codequest-progress'
const MAX_LIVES = 3
const DEFAULT_PROGRESS = {
  syntaxFragment: false, loopRune: false, apiCompass: false, hiddenByte: false,
  chestSyntaxFragment: false, chestLoopRune: false, mosslightRelic: false, coins: 0, mapNode: 'camp',
  owlbarkDefeated: false, owlbarkCrest: false,
  docksBossDefeated: false,
  completedLevels: [], masteredLevels: [], completedChallenges: [], monsterProgress: {}, questionDecks: {},
}
function loadProgress() {
  try {
    const old = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')
    const progress = {
      ...DEFAULT_PROGRESS,
      ...old,
      completedLevels: Array.isArray(old.completedLevels) ? old.completedLevels : [],
      // Older saves used completedLevels to unlock the next world. Keep those
      // worlds available when upgrading to the explicit mastery system.
      masteredLevels: Array.isArray(old.masteredLevels) ? old.masteredLevels : (Array.isArray(old.completedLevels) ? old.completedLevels : []),
      completedChallenges: Array.isArray(old.completedChallenges) ? old.completedChallenges : [],
      owlbarkDefeated: old.owlbarkDefeated === true || old.owlbarkCrest === true,
      owlbarkCrest: old.owlbarkCrest === true || old.owlbarkDefeated === true,
      docksBossDefeated: old.docksBossDefeated === true,
      monsterProgress: old.monsterProgress && typeof old.monsterProgress === 'object' && !Array.isArray(old.monsterProgress) ? old.monsterProgress : {},
      questionDecks: old.questionDecks && typeof old.questionDecks === 'object' && !Array.isArray(old.questionDecks) ? old.questionDecks : {},
    }
    progress.completedLevels = [...new Set(progress.completedLevels.filter(id => typeof id==='string'))]
    progress.masteredLevels = [...new Set(progress.masteredLevels.filter(id => typeof id==='string'))]
    for (const [levelId,reward] of [['village','syntaxFragment'],['peaks','loopRune'],['docks','apiCompass'],['mosslight','mosslightRelic']]) {
      if (progress[reward] && !progress.completedChallenges.includes(`${levelId}:reward`)) progress.completedChallenges.push(`${levelId}:reward`)
    }
    const normalizedMonsterProgress={...progress.monsterProgress}
    for(const level of LEVELS){
      if(!Object.prototype.hasOwnProperty.call(normalizedMonsterProgress,level.id))continue
      const defeated=normalizedMonsterProgress[level.id]
      normalizedMonsterProgress[level.id]=[...new Set((Array.isArray(defeated)?defeated:[])
        .filter(id=>Number.isInteger(id)&&id>=0&&(level.enemyXs.length===0||level.id==='mosslight'||id<level.enemyXs.length)))]
    }
    if(!Array.isArray(normalizedMonsterProgress.mosslight))normalizedMonsterProgress.mosslight=[]
    progress.monsterProgress=normalizedMonsterProgress
    const validDecks={...progress.questionDecks}
    for(const [levelId,bank] of Object.entries(QUESTION_BANKS)){
      const saved=progress.questionDecks[levelId]
      if(!saved||!Array.isArray(saved.order)){delete validDecks[levelId];continue}
      const questionsById=new Map(bank.map(item=>[item.id,item]))
      const order=[...new Set(saved.order.filter(id=>questionsById.has(id)))]
      const tierOrder=order.map(id=>QUESTION_DIFFICULTY_TIERS.indexOf(questionsById.get(id).difficulty))
      const tiersAreOrdered=tierOrder.every((tier,index)=>index===0||tier>=tierOrder[index-1])
      if(order.length!==bank.length||!tiersAreOrdered){
        // Keep the old single-prompt Mosslight deck's place in the new bank
        // so its first OOP question does not immediately repeat on upgrade.
        if(levelId==='mosslight'&&saved.lastQuestionId==='mosslight-foundation'){
          validDecks[levelId]={order:[],position:0,lastQuestionId:'mosslight-class-blueprint'}
        }else delete validDecks[levelId]
        continue
      }
      const position=Number.isInteger(saved.position)?Math.max(0,Math.min(saved.position,order.length)):0
      const lastQuestionId=questionsById.has(saved.lastQuestionId)?saved.lastQuestionId:null
      validDecks[levelId]={order,position,lastQuestionId}
    }
    progress.questionDecks=validDecks
    if (typeof old.mapNode !== 'string') {
      progress.mapNode = progress.completedLevels.includes('docks') ? 'docks'
        : progress.completedLevels.includes('peaks') ? 'docks'
          : progress.completedLevels.includes('village') ? 'peaks' : 'camp'
    }
    // Saves from the temporary separate-arena version return to the existing
    // Data Docks map node now that the Kraken fight lives inside that world.
    if(progress.mapNode==='docks-boss')progress.mapNode='docks'
    return progress
  } catch { return { ...DEFAULT_PROGRESS } }
}
function saveProgress(progress) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress))
    return true
  } catch(error) {
    console.error('[CodeQuest] Progress save failed', error)
    return false
  }
}
const QUESTION_DIFFICULTY_TIERS = ['beginner','intermediate','advanced']
const question = (id,topic,difficulty,prompt,choices,correct,explanation) =>
  ({id,topic,difficulty,question:prompt,choices,correct,explanation})

const VILLAGE_QUESTIONS = [
  question('village-py-variable','variables','beginner','Python: if score = 8, what is score + 2?',['10','82','6'],0,'score stores the integer 8, so adding 2 gives 10.'),
  question('village-java-variable','variables','beginner','Java: which declaration creates an integer named count?',['int count = 3;','count int = 3;','number count = 3;'],0,'Java puts the type before the variable name: int count = 3;.'),
  question('village-py-string','data-types','beginner','Python: what type is the value "blue"?',['str','int','bool'],0,'Text inside quotes is a string, whose Python type name is str.'),
  question('village-java-boolean','data-types','beginner','Java: which value can a boolean variable hold?',['true or false','any word','a decimal only'],0,'A Java boolean holds either true or false.'),
  question('village-py-print','output','beginner','Python: what does print("Hi") do?',['Displays Hi','Stores Hi in a file','Ends the program'],0,'print displays the supplied value in the program output.'),
  question('village-java-println','output','beginner','Java: what does System.out.println("Go"); do?',['Prints Go and moves to a new line','Reads keyboard input','Creates a variable'],0,'println writes the text and then ends that output line.'),
  question('village-py-reassign','variables','beginner','Python: after level = 1 and then level = 2, what is level?',['1','2','3'],1,'The second assignment replaces the value stored in level.'),
  question('village-java-final','variables','beginner','Java: what does final mean before a variable declaration?',['Its value cannot be reassigned','It is always a string','It is printed automatically'],0,'A final variable can be assigned once and cannot later be reassigned.'),
  question('village-py-add','operators','beginner','Python: what is 4 + 3 * 2?',['14','10','20'],1,'Multiplication happens before addition: 3 * 2 is 6, then 4 + 6 is 10.'),
  question('village-java-equals','operators','beginner','Java: what does 5 == 5 evaluate to?',['true','false','5'],0,'== compares the values, and 5 equals 5, so the result is true.'),
  question('village-py-assign-compare','operators','intermediate','Python: which operator checks whether a is equal to b?',['=','==','+='],1,'== compares two values; a single = assigns a value.'),
  question('village-java-and','operators','intermediate','Java: when is true && ready true?',['When both sides are true','When either side is true','Only when both are false'],0,'&& means AND, so both conditions must be true.'),
  question('village-py-elif','conditionals','intermediate','Python: if x is 2, which branch runs first in if x > 0 / elif x == 2?',['The if branch','The elif branch','Both branches'],0,'The first condition is already true, so the elif is skipped.'),
  question('village-java-else','conditionals','intermediate','Java: when does an else block run?',['When its matching if condition is false','Whenever the program starts','Only after a loop'],0,'else handles the case where the matching if condition is false.'),
  question('village-py-not','operators','intermediate','Python: what is not (3 > 5)?',['True','False','3'],0,'3 > 5 is false; not flips false to true.'),
  question('village-java-division','operators','intermediate','Java: what is 7 / 2 when both values are int?',['3','3.5','4'],0,'Integer division discards the fractional part, leaving 3.'),
  question('village-py-convert','data-types','intermediate','Python: what does int("12") produce?',['The integer 12','The string "12"','The decimal 1.2'],0,'int converts the digit text into the integer value 12.'),
  question('village-debug-colon','debugging','intermediate','Python: what is missing in if ready print("Go")?',['A colon after the condition','A semicolon at the end','A second print'],0,'Python requires a colon after an if condition: if ready:.'),
  question('village-debug-range','debugging','intermediate','Python: why does range(1, 4) stop before 4?',['The stop value is excluded','It skips odd numbers','It only allows two values'],0,'range includes its start and excludes its stop, producing 1, 2, and 3.'),
  question('village-java-greater-equal','conditionals','intermediate','Java: if points is 10, is points >= 10 true?',['true','false','Only if points is a String'],0,'>= includes equality, so 10 is greater than or equal to 10.'),
  question('village-py-add-assign','operators','advanced','Python: after coins = 4; coins += 3, what is coins?',['7','43','3'],0,'+= adds to the current value and stores the result: 4 + 3 = 7.'),
  question('village-java-double-division','data-types','advanced','Java: what is 7.0 / 2 when 7.0 is a double?',['3.5','3','4'],0,'The double operand makes the division decimal division, producing 3.5.'),
  question('village-py-loop-debug','debugging','advanced','Python: why can while count < 4 run forever if count never changes?',['The condition stays true','while runs only once','count becomes a string'],0,'A loop needs an update that eventually makes its condition false.'),
  question('village-java-string-equals','debugging','advanced','Java: how should two String values be compared for equal text?',['a.equals(b)','a = b','a.compareNumber(b)'],0,'String.equals compares text contents; == checks whether references are the same object.'),
  question('village-py-concat-debug','debugging','advanced','Python: what happens with "age: " + 8?',['A TypeError occurs','It always becomes "age: 8"','It subtracts 8'],0,'Python does not concatenate a string and integer directly; convert 8 with str(8).'),
  question('village-java-unassigned','debugging','advanced','Java: why can reading a local int before assigning it fail?',['The local variable may be uninitialized','int values cannot be read','Java prints it as zero'],0,'Java requires a local variable to be definitely assigned before it is read.'),
  question('village-py-precedence','operators','advanced','Python: what is (8 - 2) // 3?',['2','4','6'],0,'Parentheses run first: 8 - 2 is 6, then floor division by 3 gives 2.'),
  question('village-java-modulo','operators','advanced','Java: what is the remainder from 14 % 5?',['4','2','5'],0,'Five fits into fourteen twice, leaving remainder 4.'),
  question('village-py-if-debug','debugging','advanced','Python: why might an if total > 10 check never run when total is "12"?',['It compares text with a number','"12" is automatically converted','if only works with lists'],0,'A string and an integer are different types; convert the text to int first.'),
  question('village-java-short-circuit','conditionals','advanced','Java: in false && check(), does check() need to run?',['No, && stops once the left side is false','Yes, both sides always run','Only if check returns a number'],0,'Java short-circuits && because a false left side makes the whole result false.'),
]

const PEAKS_QUESTIONS = [
  question('peaks-variable','variables','beginner','Python: if snow = 4, what is snow + 2?',['6','42','2'],0,'snow stores 4, and adding 2 gives 6.'),
  question('peaks-string-type','data-types','beginner','Python: what type is "ice"?',['str','int','list'],0,'Quoted text is a string, called str in Python.'),
  question('peaks-boolean','data-types','beginner','Python: what is the value of 3 < 5?',['True','False','3'],0,'3 is less than 5, so the comparison is True.'),
  question('peaks-float','data-types','beginner','Python: what kind of number is 2.5?',['float','str','dict'],0,'A number with a decimal point is a float.'),
  question('peaks-list-create','lists','beginner','Which line creates a Python list of two values?',['items = [2, 4]','items = (2; 4)','items = {2: 4:}'],0,'Square brackets create a list containing the values 2 and 4.'),
  question('peaks-list-index','indexing','beginner','What is colors[1] in ["red", "blue", "white"]?',['red','blue','white'],1,'List indexes start at 0, so index 1 is the second item: blue.'),
  question('peaks-dict-value','dictionaries','beginner','What is gear["boots"] for gear = {"boots": 2}?',['2','boots','The dictionary length'],0,'The key "boots" maps to the value 2.'),
  question('peaks-range-count','ranges','beginner','How many times does for i in range(3) run?',['2','3','4'],1,'range(3) gives 0, 1, and 2, so the loop runs three times.'),
  question('peaks-for-list','loops','beginner','What does for item in [1, 2] do?',['Runs once for each of the two items','Runs exactly once','Adds the items together'],0,'A for loop visits each list item, so this loop runs twice.'),
  question('peaks-len','lists','beginner','What does len(["a", "b", "c"]) return?',['2','3','4'],1,'The list contains three items, so len returns 3.'),
  question('peaks-indent-if','indentation','intermediate','Where should the body of a Python if statement be placed?',['Indented under the if line','On the same line without a colon','Before the if line'],0,'Python uses indentation to mark the statements inside the if block.'),
  question('peaks-function-return','functions','intermediate','If double(n) returns n * 2, what does double(5) return?',['7','10','25'],1,'The function multiplies its input by 2, so double(5) returns 10.'),
  question('peaks-range-start-stop','ranges','intermediate','Which values come from list(range(2, 5))?',['2, 3, 4','2, 3, 4, 5','0, 1, 2, 3, 4'],0,'range starts at 2 and stops before 5, giving 2, 3, and 4.'),
  question('peaks-list-append','lists','intermediate','After nums = [1, 2]; nums.append(3), what is nums?',['[1, 2, 3]','[3, 1, 2]','[1, 2]'],0,'append adds the new value to the end of the list.'),
  question('peaks-dict-update','dictionaries','intermediate','What happens after data["wind"] = 8 when data is an empty dict?',['A key wind with value 8 is added','The dict becomes a list','The assignment is ignored'],0,'Assigning to a dictionary key creates that key and stores its value.'),
  question('peaks-enumerate','loops','intermediate','What does enumerate(items) provide in a loop?',['Each item with its index','Only the last item','A sorted copy'],0,'enumerate yields an index and its matching item on each iteration.'),
  question('peaks-range-step','ranges','intermediate','Which values are in list(range(1, 7, 2))?',['1, 3, 5','1, 3, 5, 7','2, 4, 6'],0,'The range starts at 1, steps by 2, and stops before 7.'),
  question('peaks-continue','loops','intermediate','What does continue do inside a loop?',['Skips to the next iteration','Ends the whole program','Repeats the same line forever'],0,'continue skips the rest of the current iteration and proceeds with the next one.'),
  question('peaks-slice','indexing','intermediate','What is nums[1:3] for nums = [4, 5, 6, 7]?',['[5, 6]','[4, 5, 6]','[6, 7]'],0,'A slice includes index 1 and stops before index 3.'),
  question('peaks-fstring','functions','intermediate','What does f"Hi {name}" insert inside the braces?',['The value stored in name','The word name literally every time','The list index of name'],0,'An f-string evaluates the expression inside braces and inserts its value.'),
  question('peaks-debug-range-offbyone','debugging','advanced','Why does range(1, 4) not include 4?',['The stop value is excluded','It skips even numbers','range only returns two items'],0,'Python ranges include the start and exclude the stop.'),
  question('peaks-debug-while','debugging','advanced','Why can while x < 5 become an infinite loop?',['x is never updated toward 5','while requires a list','x starts as an integer'],0,'If the loop never changes x, the condition can remain true forever.'),
  question('peaks-list-comprehension','lists','advanced','What is [n * 2 for n in [1, 2]]?',['[2, 4]','[1, 2, 2]','[3, 4]'],0,'The expression doubles each input item and builds a new list.'),
  question('peaks-dict-get','dictionaries','advanced','What does settings.get("sound", False) return if sound is missing?',['False','An automatic new key','The dictionary itself'],0,'get returns its default, False here, when the requested key is absent.'),
  question('peaks-try-except','debugging','advanced','What is try/except commonly used for?',['Handling an error without an abrupt crash','Repeating a loop','Creating a dictionary'],0,'Code in except can handle a matching error raised by the try block.'),
  question('peaks-nested-count','loops','advanced','How many times does for a in [1,2] with inner for b in [3,4] run its inner body?',['2','4','8'],1,'The inner loop runs twice for each of two outer values: 2 × 2 = 4.'),
  question('peaks-list-alias','debugging','advanced','After copy = original; copy.append(9), why did original also change?',['Both names refer to the same list','append changes every list','Python lists cannot be copied'],0,'Assignment shares the same list object; use original.copy() for a separate list.'),
  question('peaks-sort','lists','advanced','What does sorted([3, 1, 2]) return?',['A new list [1, 2, 3]','The number 3','The original list unchanged and no result'],0,'sorted returns a new list with the values in ascending order.'),
  question('peaks-indent-debug','indentation','advanced','What can inconsistent indentation cause in Python?',['An IndentationError or a different block structure','Automatic code correction','A faster loop'],0,'Indentation defines Python blocks, so inconsistent spacing can cause errors or change which lines belong to a block.'),
  question('peaks-negative-index','indexing','advanced','What does items[-1] select from a nonempty list?',['The last item','The first item','The list length'],0,'Negative index -1 selects the final item.'),
]

const DOCKS_QUESTIONS = [
  question('docks-array-index','arrays','beginner','What is values[0] for values = [7, 9, 11]?',['7','9','11'],0,'Array and list indexes start at 0, so index 0 is the first value.'),
  question('docks-array-length','arrays','beginner','How many items are in ["buoy", "boat"]?',['1','2','3'],1,'The array contains two items.'),
  question('docks-object-property','objects','beginner','What is ship.name for ship = {name: "Tide"}?',['Tide','name','The object length'],0,'The name property stores the value "Tide".'),
  question('docks-object-key','objects','beginner','In an object, what does a property key identify?',['A named value','The whole program','A network address only'],0,'A key or property name identifies the value stored in an object.'),
  question('docks-json-quote','json','beginner','In JSON, should the key name be quoted?',['Yes, with double quotes','No, never','Only if its value is a number'],0,'JSON requires object keys to be double-quoted strings.'),
  question('docks-json-boolean','json','beginner','Which is a valid JSON boolean value?',['true','True','"yes" only'],0,'JSON uses lowercase true and false without quotes for boolean values.'),
  question('docks-http-get','http','beginner','What is GET commonly used for in an HTTP API?',['Requesting data','Deleting the browser','Changing a screen color'],0,'GET requests ask a server to return a resource or data.'),
  question('docks-http-post','http','beginner','What is POST commonly used for?',['Sending data to create or process something','Reading a local array only','Closing a connection'],0,'POST commonly sends a request body for the server to process or create a resource.'),
  question('docks-status-200','responses','beginner','What does HTTP status 200 usually mean?',['The request succeeded','The page was not found','The server is offline'],0,'Status 200 indicates a successful request.'),
  question('docks-status-404','responses','beginner','What does HTTP status 404 usually mean?',['The requested resource was not found','The request succeeded','The server created an item'],0,'404 means the server could not find the requested resource.'),
  question('docks-json-parse','json','intermediate','What does JSON.parse(text) do in JavaScript?',['Converts JSON text into a JavaScript value','Converts an array to a URL','Sends an HTTP request'],0,'JSON.parse reads JSON-formatted text and creates its corresponding JavaScript value.'),
  question('docks-json-stringify','json','intermediate','What does JSON.stringify(data) do?',['Converts a JavaScript value to JSON text','Sorts every object key','Checks an HTTP status'],0,'JSON.stringify serializes a JavaScript value as JSON text.'),
  question('docks-fetch-response','apis','intermediate','After fetch(url), what does response.json() read?',['The response body as JSON data','The request URL only','The browser history'],0,'response.json() reads and parses a JSON response body.'),
  question('docks-await-json','apis','intermediate','Why is await often used with response.json()?',['Reading the body completes asynchronously','JSON values require a loop','await changes numbers into text'],0,'Reading a response body returns a promise, so await waits for that asynchronous work.'),
  question('docks-content-type','http','intermediate','Which header commonly labels a JSON request body?',['Content-Type: application/json','Accept-Language: 404','Cache-Control: array'],0,'Content-Type tells the server the request body is JSON.'),
  question('docks-array-filter','processing','intermediate','What does filter keep from an array?',['Items that pass a condition','Only the first item','The object property names'],0,'filter creates a result containing items for which its condition is true.'),
  question('docks-array-map','processing','intermediate','What does map commonly do to an array?',['Transforms each item into a new result item','Removes the network','Stops at the first false value'],0,'map applies a function to each item and returns the transformed results.'),
  question('docks-array-object','data-shapes','intermediate','How do you read the id from the first record in rows?',['rows[0].id','rows.id[1]','id.rows()'],0,'rows[0] selects the first object, then .id reads its id property.'),
  question('docks-status-201','responses','intermediate','What does HTTP status 201 usually indicate?',['A resource was created','The resource was not found','The request body is invalid JSON'],0,'201 Created reports that the request created a resource.'),
  question('docks-status-500','responses','intermediate','What does a 500-level HTTP status usually signal?',['A server-side error','A successful response','A missing array index only'],0,'5xx statuses indicate that the server encountered an error.'),
  question('docks-json-invalid-comma','json','advanced','Why is {"id": 2,} invalid JSON?',['JSON does not allow a trailing comma','JSON keys cannot be text','JSON cannot contain numbers'],0,'A trailing comma after the last property is not allowed in JSON.'),
  question('docks-request-catch','apis','advanced','Why should a request handle network errors?',['The server may be unreachable or the request may fail','Every response is always successful','Errors automatically become arrays'],0,'Network failures can reject a request, so code should handle that failure.'),
  question('docks-status-check','responses','advanced','Before using returned data, what should code check?',['Whether the response status indicates success','Whether the URL contains a number','Whether the array is empty only'],0,'Checking response.ok or status lets code handle unsuccessful responses before using their data.'),
  question('docks-nested-json','data-shapes','advanced','For data = {port: {name: "North"}}, how do you read the name?',['data.port.name','data.name.port','data[port.name] without quotes'],0,'Read the nested port object, then its name property.'),
  question('docks-reduce-total','processing','advanced','What is reduce commonly used for with numeric records?',['Combining values into one result, such as a total','Sending each value as a request','Turning every value into a property name'],0,'reduce combines array items into an accumulated result, such as a sum.'),
  question('docks-sort-numbers','processing','advanced','Why use a numeric comparator when sorting numbers in JavaScript?',['Default sorting compares values as strings','Numbers cannot be sorted','It converts JSON into an API'],0,'Without a comparator, JavaScript sorts values lexicographically, which can put 10 before 2.'),
  question('docks-pagination','apis','advanced','What does API pagination help a client do?',['Load a large result set in smaller pages','Change a response into a boolean','Skip checking errors'],0,'Pagination divides large result sets into smaller requests or pages.'),
  question('docks-optional-property','objects','advanced','What is a safe first step if a response may omit user?',['Check that user exists before reading user.name','Assume user is always present','Convert the response to a number'],0,'Validate optional nested data before accessing its properties to avoid a missing-value error.'),
  question('docks-json-array','json','advanced','Which JSON value represents a list of two numbers?',['[3, 6]','{3: 6}','(3, 6)'],0,'JSON arrays use square brackets and comma-separated values.'),
  question('docks-data-sum','processing','advanced','To total the price field in an array of order objects, what should code do?',['Read each order price and accumulate the values','Add the object names as text','Use the HTTP method GET on each number'],0,'Iterate over the orders and add each numeric price to an accumulator.'),
]
const MOSSLIGHT_QUESTIONS = [
  question('mosslight-class-blueprint','classes','beginner','In Java, what is a class?',['A blueprint that defines data and behavior for objects','A single value stored in memory','A command that repeats a loop'],0,'A class describes fields and methods that objects of that type can have.'),
  question('mosslight-new-object','objects','beginner','What does new Lantern() usually do in Java?',['Creates a Lantern object by calling its constructor','Deletes the Lantern class','Turns every Lantern method static'],0,'new creates an object and runs the selected constructor.'),
  question('mosslight-instance-field','classes','beginner','What does an instance field usually store?',['Data belonging to one object','The source code for the whole program','A value shared only by all static methods'],0,'Each object can have its own value for an instance field.'),
  question('mosslight-constructor-start','constructors','beginner','When does a Java constructor normally run?',['When an object is created','Every time any method returns','Only when the program closes'],0,'Java calls a constructor as part of creating an object with new.'),
  question('mosslight-method-action','methods','beginner','What is a method in a Java class?',['A named block of code that can perform an action','A special kind of package folder','A value that can only be true or false'],0,'Methods define actions or calculations that objects or classes can perform.'),
  question('mosslight-object-instance','objects','beginner','If `Mushroom m = new Mushroom();`, what is `m`?',['A reference to a Mushroom object','The Mushroom class definition itself','A constructor parameter'],0,'new Mushroom() creates an object, and m refers to that instance.'),
  question('mosslight-this','objects','beginner','In an instance method, what does `this` refer to?',['The current object','The parent class only','The next object created'],0,'this refers to the current object whose instance method is running.'),
  question('mosslight-constructor-name','constructors','beginner','What must a Java constructor name match?',['The class name','The package name','The name of every field'],0,'A constructor uses the same name as its class and has no return type.'),
  question('mosslight-getter','encapsulation','beginner','What is a getter commonly used for?',['Reading a field through a method','Creating a subclass','Stopping a constructor from running'],0,'A getter provides controlled access to a value, often held in a private field.'),
  question('mosslight-method-return','methods','beginner','What does `return total;` do in a method?',['Sends total back to the caller and ends that method','Creates a new class named total','Runs the method one more time'],0,'return provides the result to the caller and exits the current method.'),
  question('mosslight-private-field','encapsulation','intermediate','Why might a field be declared `private`?',['To prevent direct access from other classes','To make the field available everywhere','To make the field a constructor'],0,'private hides direct field access so the class can control how its data changes.'),
  question('mosslight-extends','inheritance','intermediate','What does `class Bat extends Creature` mean?',['Bat is a subclass of Creature','Creature is created inside Bat','Bat cannot have methods'],0,'extends declares that Bat inherits from the Creature class.'),
  question('mosslight-polymorphic-reference','polymorphism','intermediate','If `Creature c = new Bat();`, what does c refer to?',['A Bat object usable through a Creature reference','A Creature object that cannot be a Bat','The Bat constructor itself'],0,'A superclass reference can hold an instance of a subclass.'),
  question('mosslight-override','polymorphism','intermediate','What does a subclass do when it overrides a method?',['Provides its own implementation of an inherited method','Deletes the method from every class','Changes the parent class name'],0,'Overriding lets a subclass replace an inherited method implementation.'),
  question('mosslight-method-parameter','methods','intermediate','In `glow(int strength)`, what is strength?',['A parameter that receives an argument','A constructor with no name','A field that must be static'],0,'strength is a parameter; a caller supplies its value as an argument.'),
  question('mosslight-constructor-overload','constructors','intermediate','How can a class offer two ways to create its objects?',['Define overloaded constructors with different parameter lists','Give the class two different names','Make every field a method'],0,'Constructors can be overloaded when their parameter lists differ.'),
  question('mosslight-super-constructor','inheritance','intermediate','What can `super(color);` do inside a subclass constructor?',['Call a matching constructor in the parent class','Create a new parent source file','Return the color from the constructor'],0,'super(...) invokes a parent constructor and must be the first constructor statement.'),
  question('mosslight-static-field','classes','intermediate','A `static` field belongs to what?',['The class itself and is shared by its instances','Only the constructor currently running','A different copy in every method'],0,'A static field is associated with the class rather than one individual instance.'),
  question('mosslight-override-annotation','debugging','intermediate','What does `@Override` help the compiler check?',['That a method is intended to override an inherited method','That a field is private','That a loop runs exactly twice'],0,'The annotation makes the compiler report an error if no matching method is overridden.'),
  question('mosslight-null-debug','debugging','intermediate','What commonly causes a `NullPointerException`?',['Calling a method through a reference that is null','Using a class with two methods','Returning an integer from a method'],0,'A null reference points to no object, so calling an instance method through it fails.'),
  question('mosslight-abstract-class','classes','advanced','Can Java code directly create an object of an abstract class?',['No, an abstract class cannot be instantiated directly','Yes, but only with `new abstract`','Yes, if all fields are private'],0,'An abstract class may define shared behavior, but a concrete subclass must be instantiated.'),
  question('mosslight-interface-implements','inheritance','advanced','What does `class Wisp implements Glowable` declare?',['Wisp agrees to implement the Glowable interface contract','Glowable becomes a constructor parameter','Wisp is a field inside Glowable'],0,'implements declares that the class provides the interface methods it must implement.'),
  question('mosslight-dynamic-dispatch','polymorphism','advanced','Which version of an overridden instance method runs for `Creature c = new Bat(); c.call();`?',['Bat’s version, if Bat overrides call','Always Creature’s version','Neither version; the reference must be renamed'],0,'Java chooses an overridden instance method using the object’s runtime type.'),
  question('mosslight-super-method','inheritance','advanced','What does `super.describe()` call from an overriding method?',['The parent class implementation of describe','The current constructor again','Every subclass method named describe'],0,'super.method() explicitly invokes the parent implementation of that method.'),
  question('mosslight-encapsulation-validation','encapsulation','advanced','How can a class protect a health value from becoming negative?',['Keep it private and validate values in a method','Make it public and trust every caller','Rename the field to health2'],0,'A private field plus a validating method keeps invalid values from being stored.'),
  question('mosslight-composition','objects','advanced','A Tree has a `Lantern` field. Which design relationship is this?',['Composition: a Tree has a Lantern','Inheritance: Lantern is a Tree','Overriding: Tree replaces Lantern'],0,'A field holding another object is a has-a relationship, often described as composition.'),
  question('mosslight-equals-debug','debugging','advanced','For two separate String objects with the same text, what checks their text in Java?',['a.equals(b)','a = b','a.length == b.length'],0,'String.equals compares character content; == compares whether references identify the same object.'),
  question('mosslight-constructor-chain','constructors','advanced','What does `this(5);` do inside an overloaded constructor?',['Calls another constructor in the same class','Calls a method on the current object named 5','Creates a subclass'],0,'this(...) chains to another constructor in the same class and must appear first.'),
  question('mosslight-inherited-access','inheritance','advanced','A subclass cannot directly read a parent’s private field. What is a safe design?',['Provide a suitable public or protected method in the parent','Change the field to a local variable','Use the field name without an object'],0,'The parent can expose a method that gives controlled access while keeping the field private.'),
  question('mosslight-uninitialized-local','debugging','advanced','Why can Java reject reading a local variable before assigning it?',['Local variables must be definitely assigned before use','Java local variables always start as empty strings','Methods cannot read numbers'],0,'Java checks that local variables receive a value on every path before they are read.'),
]
const PEAKS_MONSTER_TYPES = ['frost-yeti','ice-slime','crystal-bat','snow-wolf']
const MOSSLIGHT_MONSTER_TYPES = ['lumen-capling','prism-wisp','rootbound-sentinel','glimmer-sprite']
const QUESTION_BANKS = {village:VILLAGE_QUESTIONS,peaks:PEAKS_QUESTIONS,docks:DOCKS_QUESTIONS,mosslight:MOSSLIGHT_QUESTIONS}

const LEVELS = [
  { id: 'village', name: 'BYTEWOOD VILLAGE', sky: 0x8bd8ef, ground: 0x39834a, accent: 0x75c654, length: 3000, spawn: 72, reward: 'syntaxFragment', question: 'What does print() do in Python?', choices: ['Displays text on screen', 'Deletes a variable', 'Closes the game'], correct: 0,
    platforms: [[300,390,120],[520,330,120],[780,390,160],[1060,320,150],[1320,390,130],[1610,330,150],[1930,390,160],[2240,320,150],[2540,390,170]], gaps: [[430,510],[950,1030],[1460,1570],[2110,2220]], blocks: [[590,258],[1360,318],[2290,248]], coinRows: [[210,370,4],[620,300,3],[1130,290,4],[1720,300,4],[2360,290,4]], enemyXs: [700,1220,1840,2480,2700,2050], monsterTypes: ['forest-slime','forest-slime','forest-slime','forest-slime','mushroom-sprite','leafling'], checkpoints: [{x:220,respawnX:220},{x:640,respawnX:640},{x:1140,respawnX:1140},{x:1770,respawnX:1770}] },
  { id: 'peaks', name: 'PYTHON PEAKS', sky: 0x7289c8, ground: 0x586d83, accent: 0xb9d6e9, length: 3300, spawn: 70, reward: 'loopRune', question: 'Which tool repeats code a known number of times?', choices: ['A for loop', 'print()', 'A string'], correct: 0,
    platforms: [[290,380,120],[510,310,130],[790,360,150],[1100,290,140],[1400,365,140],[1710,300,130],[2010,370,150],[2320,300,140],[2630,360,180],[2940,290,150]], gaps: [[420,500],[950,1080],[1580,1690],[2190,2300],[2840,2930]], blocks: [[560,238],[1460,292],[2380,228]], coinRows: [[320,345,3],[830,325,4],[1170,255,3],[1770,265,3],[2670,325,4]], enemyXs: [720,1330,1940,2740], checkpoints: [{x:1505,respawnX:1505}] },
  { id: 'docks', name: 'DATA DOCKS', sky: 0x4e9fc4, ground: 0x476e78, accent: 0x64c9ce, length: 5000, spawn: 70, reward: 'apiCompass', question: 'An API returns a weather code. What should your program do next?', choices: ['Read the response data', 'Delete the internet', 'Turn off the screen'], correct: 0,
    regularExitX: 3220, bossArenaStart: 3500, bossX: 4450, finalGateX: 4860,
    platforms: [[300,370,150],[560,300,130],[850,360,160],[1160,290,140],[1450,370,130],[1740,310,150],[2060,370,150],[2360,290,140],[2670,350,170],[3000,290,160]], gaps: [[460,550],[1010,1140],[1580,1710],[2210,2330],[2860,2980]], blocks: [[610,228],[1510,278],[2420,218]], coinRows: [[330,335,4],[600,265,3],[900,325,4],[1800,275,4],[2730,315,4]], enemyXs: [760,1390,1990,2780], checkpoint: 1800 },
  { id: 'mosslight', mapNode: 'cave', name: 'MOSSLIGHT CACHE', sky: 0x151d32, ground: 0x344b42, accent: 0x83bd7b, length: 2500, spawn: 72, reward: 'mosslightRelic', rewardLabel: 'Mosslight Relic', question: 'In Java, what is a class?', choices: ['A blueprint for creating objects', 'A loop that repeats code', 'A list of web pages'], correct: 0, explanation: 'A class defines the data and behavior that objects of that type can have.',
    platforms: [[330,390,140],[600,320,130],[880,380,150],[1190,300,150],[1480,370,140],[1780,310,160],[2080,380,150]], gaps: [[470,545],[1020,1120],[1640,1740],[2240,2320]], blocks: [[650,248],[1260,228],[1940,248]], coinRows: [[220,365,4],[680,285,3],[1270,265,4],[1850,275,3],[2140,345,3]], enemyXs: [170,820,1400,1980], monsterTypes: MOSSLIGHT_MONSTER_TYPES, checkpoints: [{x:720,respawnX:720},{x:1510,respawnX:1510}] },
]

function isLevelMastered(progress, levelId) {
  return progress.masteredLevels.includes(levelId)
}
function isLevelUnlocked(progress, levelIndex) {
  if(LEVELS[levelIndex]?.id==='mosslight')return isLevelMastered(progress,'village')
  return LEVELS.slice(0, levelIndex).every(level => isLevelMastered(progress, level.id))
}

class PlatformScene extends Phaser.Scene {
  constructor(key, index) { super(key); this.levelIndex = index }
    init(data) {
    this.entryMapNode = data?.mapNode || null
  }
  preload() {
    for (const animation of ['idle','walk','run','jump','fall','land','hurt','victory','collect','death']) {
      const key = `hero-${animation}`
      if (!this.textures.exists(key)) {
        this.load.spritesheet(key, `/assets/characters/hero/${key}.png`, {
          frameWidth: 64,
          frameHeight: 64,
        })
      }
    }
    if (this.levelIndex === 0) {
      for (const [key, path] of [
        ['bytewood-far-bg','/assets/backgrounds/bytewood/bytewood-far.png'],
        ['bytewood-mid-bg','/assets/backgrounds/bytewood/bytewood-mid.png'],
        ['bytewood-foreground-bg','/assets/backgrounds/bytewood/bytewood-foreground.png'],
      ]) {
        if (!this.textures.exists(key)) this.load.image(key, path)
      }
      for (const [type, folder, filePrefix] of [
        ['forest-slime','forest-slime','slime'],
        ['mushroom-sprite','mushroom-sprite','mushroom'],
        ['leafling','leafling','leafling'],
        ['owlbark','owlbark','owlbark'],
      ]) {
        for (const animation of ['idle','attack','hurt','defeat']) {
          const textureKey = `${type}-${animation}-sheet`
          if (!this.textures.exists(textureKey)) {
            this.load.spritesheet(textureKey, `/assets/characters/monsters/${folder}/${filePrefix}-${animation}.png`, {
              frameWidth: 64,
              frameHeight: 64,
            })
          }
        }
      }
    }
    if (this.levelIndex === 1) {
      for (const [key, path] of [
        ['python-peaks-far-bg','/assets/backgrounds/python-peaks/peaks-far.png'],
        ['python-peaks-mid-bg','/assets/backgrounds/python-peaks/peaks-mid.png'],
        ['python-peaks-foreground-bg','/assets/backgrounds/python-peaks/peaks-foreground.png'],
      ]) {
        if (!this.textures.exists(key)) this.load.image(key, path)
      }
      for (const type of PEAKS_MONSTER_TYPES) {
        for (const animation of ['idle','attack','hurt','defeat']) {
          const textureKey = `${type}-${animation}-sheet`
          if (!this.textures.exists(textureKey)) {
            this.load.spritesheet(textureKey, `/assets/characters/monsters/python-peaks/${type}-${animation}.png`, {
              frameWidth: 64,
              frameHeight: 64,
            })
          }
        }
      }
    }
    if (this.levelIndex === 3) {
      for (const [key,path] of [
        ['mosslight-far-panorama','/assets/backgrounds/mosslight/mosslight-far-panorama.png'],
        ['mosslight-mid-panorama','/assets/backgrounds/mosslight/mosslight-mid-panorama.png'],
        ['mosslight-foreground-panorama','/assets/backgrounds/mosslight/mosslight-foreground-panorama.png'],
      ]) {
        if (!this.textures.exists(key)) this.load.image(key,path)
      }
      for (const animation of ['idle','attack','hurt','defeat']) {
        const textureKey=`lumen-capling-${animation}-sheet`
        if(!this.textures.exists(textureKey))this.load.spritesheet(textureKey,`/assets/characters/monsters/mosslight/lumen-capling-${animation}.png`,{
          frameWidth:64,
          frameHeight:64,
        })
      }
    }
  }
  createQuestionDeck(levelId,lastQuestionId=null){
    const bank=QUESTION_BANKS[levelId]||[]
    const order=[]
    for(const difficulty of QUESTION_DIFFICULTY_TIERS){
      const tier=bank.filter(item=>item.difficulty===difficulty)
      for(let i=tier.length-1;i>0;i--){
        const j=Phaser.Math.Between(0,i)
        ;[tier[i],tier[j]]=[tier[j],tier[i]]
      }
      if(tier.length>1&&tier[0]?.id===lastQuestionId){
        const swapIndex=tier.findIndex(item=>item.id!==lastQuestionId)
        ;[tier[0],tier[swapIndex]]=[tier[swapIndex],tier[0]]
      }
      order.push(...tier.map(item=>item.id))
    }
    return {order,position:0,lastQuestionId}
  }
  nextWorldQuestion(levelId){
    const bank=QUESTION_BANKS[levelId]
    if(!this.progress)return null
    if(!bank)return null
    this.progress.questionDecks ||= {}
    let deck=this.progress.questionDecks[levelId]
    if(!deck||!Array.isArray(deck.order)||deck.order.length!==bank.length||deck.position>=deck.order.length){
      deck=this.createQuestionDeck(levelId,deck?.lastQuestionId||null)
      this.progress.questionDecks[levelId]=deck
    }
    const selected=bank.find(item=>item.id===deck.order[deck.position])
    if(!selected){
      deck=this.createQuestionDeck(levelId,deck.lastQuestionId||null)
      this.progress.questionDecks[levelId]=deck
      return this.nextWorldQuestion(levelId)
    }
    deck.position+=1
    deck.lastQuestionId=selected.id
    saveProgress(this.progress)
    return selected
  }
  nextDocksBossQuestion(){
    const bank=QUESTION_BANKS.docks
    if(!this.progress||!bank)return null
    this.progress.questionDecks ||= {}
    const lastQuestionId=this.progress.questionDecks.docks?.lastQuestionId||null
    let deck=this.progress.questionDecks.docks
    if(!deck||!Array.isArray(deck.order)||deck.order.length!==bank.length||deck.position>=deck.order.length){
      deck=this.createQuestionDeck('docks',lastQuestionId)
      this.progress.questionDecks.docks=deck
    }
    const targetTier=this.docksBossHealth>6?0:this.docksBossHealth>3?1:2
    let index=deck.order.findIndex((id,position)=>position>=deck.position&&
      QUESTION_DIFFICULTY_TIERS.indexOf(bank.find(item=>item.id===id)?.difficulty)>=targetTier)
    if(index<0){
      deck=this.createQuestionDeck('docks',deck.lastQuestionId||null)
      this.progress.questionDecks.docks=deck
      index=deck.order.findIndex(id=>QUESTION_DIFFICULTY_TIERS.indexOf(bank.find(item=>item.id===id)?.difficulty)>=targetTier)
    }
    if(index<0)return this.nextWorldQuestion('docks')
    const selected=bank.find(item=>item.id===deck.order[index])
    if(!selected)return this.nextWorldQuestion('docks')
    // Advance past skipped easier items so no Docks question is repeated
    // before its saved shuffled deck is exhausted.
    deck.position=index+1
    deck.lastQuestionId=selected.id
    saveProgress(this.progress)
    return selected
  }
  nextWorldRewardQuestion(levelId){
    if(levelId==='mosslight'){
      const level=LEVELS.find(item=>item.id==='mosslight')
      return {id:'mosslight-relic-reward',topic:'classes',difficulty:'beginner',question:level.question,choices:level.choices,correct:level.correct,explanation:level.explanation}
    }
    return this.nextWorldQuestion(levelId)
  }
  createHeroAnimations() {
    const frameCounts = { idle: 4, walk: 8, run: 8, jump: 8, fall: 8, land: 8, hurt: 8, victory: 8, collect: 8, death: 8 }
    for (const [name, frameCount] of Object.entries(frameCounts)) {
      const key = `hero-${name}`
      if (this.anims.exists(key)) continue
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(key, { start: 0, end: frameCount - 1 }),
        frameRate: ['land','hurt','victory','collect','death'].includes(name) ? 12 : 10,
        repeat: ['land','hurt','victory','collect','death'].includes(name) ? 0 : -1,
      })
    }
  }
  createVillageMonsterAnimations() {
    if (this.levelIndex !== 0) return
    for (const type of ['forest-slime','mushroom-sprite','leafling','owlbark']) {
      for (const name of ['idle','attack','hurt','defeat']) {
        const key = `${type}-${name}`
        if (this.anims.exists(key)) continue
        this.anims.create({
          key,
          frames: this.anims.generateFrameNumbers(`${key}-sheet`, { start: 0, end: 6 }),
          frameRate: name === 'idle' ? 8 : 12,
          repeat: name === 'idle' ? -1 : 0,
        })
      }
    }
  }
  createPythonPeaksMonsterAnimations() {
    if (this.levelIndex !== 1) return
    for (const type of PEAKS_MONSTER_TYPES) {
      for (const name of ['idle','attack','hurt','defeat']) {
        const key = `${type}-${name}`
        if (this.anims.exists(key)) continue
        this.anims.create({
          key,
          frames: this.anims.generateFrameNumbers(`${key}-sheet`, { start: 0, end: 6 }),
          frameRate: name === 'idle' ? 8 : 12,
          repeat: name === 'idle' ? -1 : 0,
        })
      }
    }
  }
  createMosslightMonsterAnimations(){
    if(this.levelIndex!==3)return
    for(const name of ['idle','attack','hurt','defeat']){
      const key=`lumen-capling-${name}`
      if(this.anims.exists(key))continue
      this.anims.create({
        key,
        frames:this.anims.generateFrameNumbers(`lumen-capling-${name}-sheet`,{start:0,end:6}),
        frameRate:name==='idle'?8:12,
        repeat:name==='idle'?-1:0,
      })
    }
  }
  playVillageMonsterAnimation(monster, name, onComplete) {
    const type = monster?.getData('monsterType')
    const key = `${type}-${name}`
    if (!monster?.active || !this.anims.exists(key)) return
    if (onComplete) monster.once(`animationcomplete-${key}`, onComplete)
    monster.play(key)
  }
  playPythonPeaksMonsterAnimation(monster, name, onComplete) {
    const type = monster?.getData('monsterType')
    const key = `${type}-${name}`
    if (!monster?.active || !this.anims.exists(key)) return
    if (onComplete) monster.once(`animationcomplete-${key}`, onComplete)
    if (monster.anims.currentAnim?.key !== key) monster.play(key)
  }
  createMosslightMonsterPlaceholder(type,x,y){
    // Art is a separate child object: replacing it with a sprite sheet later
    // will not change the enemy's invisible rectangle or Arcade body.
    const visual=this.add.container(x,y).setDepth(10)
    const g=this.add.graphics()
    visual.add(g)
    const outline=0x14231f
    if(type==='prism-wisp'){
      g.fillStyle(0x53dbe4,.14).fillCircle(0,-36,32)
      g.fillStyle(outline).fillTriangle(0,-67,25,-39,0,-9).fillTriangle(0,-67,0,-9,-25,-39)
      g.fillStyle(0x277d96).fillTriangle(0,-62,19,-39,0,-15).fillTriangle(0,-62,0,-15,-19,-39)
      g.fillStyle(0x86f6ef).fillTriangle(0,-61,0,-40,15,-40).fillTriangle(0,-40,17,-37,0,-16)
      g.fillStyle(0x3976ad).fillTriangle(0,-61,-16,-39,0,-40).fillTriangle(-16,-39,0,-16,0,-40)
      g.fillStyle(0xd5ffff).fillRect(-4,-56,4,12).fillRect(-13,-41,5,3)
      g.fillStyle(outline).fillRect(-8,-36,4,4).fillRect(5,-36,4,4).fillRect(-3,-26,7,3)
      g.fillStyle(0x8ce9ff).fillRect(-31,-42,4,4).fillRect(27,-51,3,3).fillRect(24,-20,4,4).fillRect(-27,-18,3,3)
    }else if(type==='rootbound-sentinel'){
      g.fillStyle(0x7ab976,.12).fillCircle(0,-34,36)
      g.fillStyle(outline).fillRect(-23,-53,46,40).fillRect(-31,-48,10,23).fillRect(21,-48,10,23)
      g.fillStyle(0x465d50).fillRect(-19,-49,38,33).fillRect(-28,-44,7,16).fillRect(21,-44,7,16)
      g.fillStyle(0x77905b).fillRect(-16,-52,31,7).fillRect(-10,-57,21,5).fillRect(-25,-46,7,5).fillRect(18,-46,8,5)
      g.fillStyle(0x90bd67).fillRect(-12,-50,6,3).fillRect(2,-55,8,3).fillRect(17,-43,4,3)
      g.fillStyle(0x172720).fillRect(-12,-39,7,6).fillRect(6,-39,7,6)
      g.fillStyle(0xa8ef8c).fillRect(-10,-37,3,3).fillRect(8,-37,3,3)
      g.fillStyle(outline).fillRect(-16,-13,13,13).fillRect(3,-13,13,13)
      g.fillStyle(0x52664c).fillRect(-13,-10,9,8).fillRect(6,-10,9,8)
      g.fillStyle(0x4c754a).fillRect(-31,-28,8,4).fillRect(-35,-24,9,4).fillRect(24,-28,7,4).fillRect(29,-24,8,4)
    }else{
      g.fillStyle(0x9c78ed,.17).fillCircle(0,-39,31)
      g.fillStyle(outline).fillTriangle(0,-64,22,-39,0,-9).fillTriangle(0,-64,0,-9,-22,-39)
      g.fillStyle(0x6758b8).fillTriangle(0,-59,17,-39,0,-15).fillTriangle(0,-59,0,-15,-17,-39)
      g.fillStyle(0xc6a6ff).fillTriangle(0,-58,0,-40,13,-40).fillTriangle(0,-40,0,-17,-14,-39)
      g.fillStyle(0xf4e5ff).fillRect(-5,-52,4,4).fillRect(7,-45,4,3).fillRect(-2,-33,4,3)
      g.fillStyle(outline).fillRect(-10,-39,4,4).fillRect(6,-39,4,4)
      g.fillStyle(0x34284e).fillRect(-6,-29,12,3)
      g.fillStyle(0x8e78df).fillTriangle(-9,-11,9,-11,0,0).fillTriangle(-6,0,6,0,0,-7)
      g.fillStyle(0xe2c5ff).fillRect(-29,-47,4,4).fillRect(26,-32,3,3).fillRect(-23,-19,3,3).fillRect(20,-56,4,4)
    }
    return visual
  }
  playMosslightMonsterAnimation(monster,name,onComplete){
    const visual=monster?.getData('monsterVisual')
    if(!monster?.active||!visual?.active)return
    if(monster.getData('monsterType')==='lumen-capling'){
      const key=`lumen-capling-${name}`
      if(!this.anims.exists(key))return
      if(onComplete)visual.once(`animationcomplete-${key}`,onComplete)
      if(visual.anims.currentAnim?.key!==key)visual.play(key)
      return
    }
    this.tweens.killTweensOf(visual)
    const baseX=monster.getData('visualX'),baseY=monster.getData('visualY')
    visual.setPosition(baseX,baseY).setAlpha(1).setScale(1).setAngle(0)
    if(name==='idle'){
      const period=monster.getData('monsterIndex')%2?650:540
      this.tweens.add({targets:visual,y:baseY-3,duration:period,yoyo:true,repeat:-1,ease:'Sine.InOut'})
      return
    }
    if(name==='attack'){
      const direction=this.player.x<monster.x?-1:1
      this.tweens.add({targets:visual,x:baseX+direction*7,y:baseY-3,angle:direction*3,duration:150,yoyo:true,onComplete:()=>{
        visual.setPosition(baseX,baseY).setAngle(0)
        onComplete?.()
      }})
      return
    }
    if(name==='hurt'){
      this.tweens.add({targets:visual,alpha:.38,angle:4,duration:70,yoyo:true,repeat:2,onComplete:()=>{
        visual.setAlpha(1).setAngle(0)
        onComplete?.()
      }})
      return
    }
    if(name==='defeat'){
      this.tweens.add({targets:visual,alpha:0,y:baseY+18,scaleY:.2,duration:360,onComplete:()=>onComplete?.()})
    }
  }
  playOwlbarkAnimation(name, onComplete) {
    if (!this.owlbark?.active || !this.anims.exists(`owlbark-${name}`)) return
    if (onComplete) this.owlbark.once(`animationcomplete-owlbark-${name}`, onComplete)
    this.owlbark.play(`owlbark-${name}`)
  }
  createOwlbark() {
    this.owlbarkDefeatAnimationComplete = this.progress.owlbarkDefeated
    if (this.level.id !== 'village' || this.progress.owlbarkDefeated) return
    const x = 2820
    this.owlbarkShadow = this.add.ellipse(x, 470, 62, 14, 0x171b1b, .28).setDepth(2)
    this.owlbark = this.add.sprite(x, 430, 'owlbark-idle-sheet').setScale(1.25).setDepth(3)
    this.owlbark.once('destroy',()=>this.owlbarkShadow?.destroy())
    this.physics.add.existing(this.owlbark)
    this.owlbark.body.setAllowGravity(false).setImmovable(true).setSize(52, 62)
    this.playOwlbarkAnimation('idle')
    this.owlbarkHealth = 4
    this.owlbarkMaxHealth = 4
    this.owlbarkEncounterStarted = false
    this.owlbarkIntroShown = false
    this.owlbarkState = 'dormant'
    this.owlbarkPatternIndex = 0
    this.owlbarkQuestionIndex = 0
    this.owlbarkAttackHitPlayer = false
    this.owlbarkWarning = this.add.rectangle(x, 452, 250, 58, 0xffd65a, .28).setDepth(4).setVisible(false)
    this.owlbarkPoundWarning = this.add.ellipse(x, 458, 170, 62, 0xffd65a, .28).setDepth(4).setVisible(false)
    this.owlbarkWarningText = this.add.text(0, 0, '', {
      fontFamily:'monospace',fontSize:'16px',fontStyle:'bold',color:'#fff4c0',
      backgroundColor:'#18232f',padding:{x:10,y:6},align:'center',
    }).setOrigin(.5).setScrollFactor(0).setDepth(210).setVisible(false)
    this.owlbarkHealthLabel = this.add.text(0, 0, '', {
      fontFamily:'monospace',fontSize:'13px',fontStyle:'bold',color:'#fff4c0',
      backgroundColor:'#18232f',padding:{x:8,y:4},
    }).setOrigin(.5).setScrollFactor(0).setDepth(211).setVisible(false)
    this.owlbarkHealthBack = this.add.rectangle(0, 0, 320, 14, 0x26333b).setOrigin(0, .5).setScrollFactor(0).setDepth(211).setVisible(false)
    this.owlbarkHealthFill = this.add.rectangle(0, 0, 320, 10, 0xc7474e).setOrigin(0, .5).setScrollFactor(0).setDepth(212).setVisible(false)
    this.layoutOwlbarkUI()
    this.scale.on('resize', this.layoutOwlbarkUI, this)
    this.physics.add.overlap(this.player, this.owlbark, () => this.startOwlbarkEncounter())
  }
  layoutOwlbarkUI() {
    if (!this.owlbarkHealthBack) return
    const width = Math.max(150, Math.min(320, this.scale.width - 48))
    const left = (this.scale.width - width) / 2
    this.owlbarkHealthBack.setPosition(left, 42).setSize(width, 14)
    this.owlbarkHealthFill.setPosition(left + 2, 42).setSize((width - 4) * (this.owlbarkHealth / this.owlbarkMaxHealth), 10)
    this.owlbarkHealthLabel.setPosition(this.scale.width / 2, 19)
    this.owlbarkWarningText.setPosition(this.scale.width / 2, 104)
    this.layoutOwlbarkRetreatButton()
  }
  layoutOwlbarkRetreatButton() {
    this.owlbarkRetreatButton?.setPosition(this.scale.width - 72, 24)
  }
  startOwlbarkEncounter() {
    if (!this.owlbark?.active || this.owlbarkEncounterStarted || this.progress.owlbarkDefeated) return
    this.owlbarkEncounterStarted = true
    this.owlbarkHealthBack.setVisible(true)
    this.owlbarkHealthFill.setVisible(true)
    this.owlbarkHealthLabel.setText(`OWLBARK  ${this.owlbarkHealth}/${this.owlbarkMaxHealth}`).setVisible(true)
    if (!this.owlbarkIntroShown) {
      this.owlbarkIntroShown = true
      this.owlbarkState = 'intro'
      this.owlbarkStateUntil = this.time.now + 2200
      this.toast('OWL BARK, THE CANOPY GUARDIAN! Answer well and watch for its attacks.')
    } else {
      this.owlbarkState = 'waiting'
      this.owlbarkStateUntil = this.time.now + 500
    }
  }
  startOwlbarkAttack() {
    const pattern = this.owlbarkPatternIndex++ % 2 === 0 ? 'wing' : 'pound'
    this.owlbarkAttackPattern = pattern
    this.owlbarkAttackHitPlayer = false
    this.owlbarkState = 'warning'
    this.owlbarkStateUntil = this.time.now + 900
    this.owlbarkWarningText.setText(pattern === 'wing' ? 'WING SWEEP — JUMP!' : 'GROUND POUND — MOVE AWAY!').setVisible(true)
    this.owlbarkWarning.setVisible(pattern === 'wing').setFillStyle(0xffd65a, .3)
    this.owlbarkPoundWarning.setVisible(pattern === 'pound').setFillStyle(0xffd65a, .3)
    this.playOwlbarkAnimation('attack')
  }
  activateOwlbarkAttack() {
    this.owlbarkState = 'attack'
    this.owlbarkStateUntil = this.time.now + 420
    this.owlbarkWarning.setFillStyle(0xf04b4b, .42)
    this.owlbarkPoundWarning.setFillStyle(0xf04b4b, .42)
    this.playOwlbarkAnimation('attack')
  }
  updateOwlbark() {
    if (!this.owlbark?.active || this.heroDeathPending || this.puzzleOpen || !this.owlbarkEncounterStarted || this.owlbarkState === 'defeated' || this.owlbarkState === 'question') return
    const distance = Math.abs(this.player.x - this.owlbark.x)
    if (this.owlbarkState === 'retreating') {
      if (distance > 360) {
        this.owlbarkState = 'waiting'
        this.owlbarkStateUntil = this.time.now + 600
      }
      return
    }
    if (distance > 390) {
      this.owlbarkWarning.setVisible(false)
      this.owlbarkPoundWarning.setVisible(false)
      this.owlbarkWarningText.setVisible(false)
      this.owlbarkState = 'waiting'
      this.owlbarkStateUntil = this.time.now + 600
      this.playOwlbarkAnimation('idle')
      return
    }
    if (this.owlbarkState === 'intro') {
      if (this.time.now >= this.owlbarkStateUntil) {
        this.owlbarkState = 'waiting'
        this.owlbarkStateUntil = this.time.now + 500
      }
    } else if (this.owlbarkState === 'waiting' && this.time.now >= this.owlbarkStateUntil) {
      this.startOwlbarkAttack()
    } else if (this.owlbarkState === 'warning' && this.time.now >= this.owlbarkStateUntil) {
      this.activateOwlbarkAttack()
    } else if (this.owlbarkState === 'attack') {
      const playerY = this.player.y
      const hit = this.owlbarkAttackPattern === 'wing'
        ? distance < 155 && playerY > this.owlbark.y - 48
        : distance < 105 && playerY > this.owlbark.y - 38
      if (hit && !this.owlbarkAttackHitPlayer) {
        this.owlbarkAttackHitPlayer = true
        this.loseLifeToMonster(-1)
        if (this.heroDeathPending) return
      }
      if (this.time.now >= this.owlbarkStateUntil) {
        this.owlbarkWarning.setVisible(false)
        this.owlbarkPoundWarning.setVisible(false)
        this.playOwlbarkAnimation('idle')
        this.askOwlbarkQuestion()
      }
    } else if (this.owlbarkState === 'recovery' && this.time.now >= this.owlbarkStateUntil) {
      this.owlbarkState = 'waiting'
      this.owlbarkStateUntil = this.time.now
    }
  }
  askOwlbarkQuestion() {
    const q = this.nextWorldQuestion('village')
    this.owlbarkState = 'question'
    this.showChallenge(q.question, q.choices, q.correct, () => this.damageOwlbark(), {
      explanation:q.explanation,
      onIncorrect: () => {
        if (!this.owlbarkAttackHitPlayer) {
          this.owlbarkAttackHitPlayer = true
          this.loseLifeToMonster(-1)
        }
      },
    })
    this.owlbarkRetreatButton = this.add.text(0, 0, 'RETREAT', {
      fontFamily:'monospace',fontSize:'12px',color:'#fff',backgroundColor:'#69424a',padding:{x:8,y:6},
    }).setOrigin(.5).setScrollFactor(0).setDepth(320).setInteractive({useHandCursor:true})
    this.owlbarkRetreatButton.on('pointerdown', () => this.retreatFromOwlbark())
    this.layoutOwlbarkRetreatButton()
    this.scale.on('resize', this.layoutOwlbarkRetreatButton, this)
  }
  retreatFromOwlbark() {
    if (this.owlbarkState !== 'question') return
    this.puzzleOpen = false
    this.challengeFn = null
    this.challengeWrongFn = null
    this.clearChallengeUI()
    this.notice.setVisible(false)
    this.physics.world.resume()
    this.owlbarkWarningText.setVisible(false)
    this.owlbarkState = 'retreating'
  }
  damageOwlbark() {
    if (this.owlbarkState !== 'question' || this.progress.owlbarkDefeated) return
    this.owlbarkHealth = Math.max(0, this.owlbarkHealth - 1)
    this.owlbarkHealthFill.setSize((this.owlbarkHealthBack.width - 4) * (this.owlbarkHealth / this.owlbarkMaxHealth), 10)
    this.owlbarkHealthLabel.setText(`OWLBARK  ${this.owlbarkHealth}/${this.owlbarkMaxHealth}`)
    this.playOwlbarkAnimation('hurt', () => {
      if (this.owlbark?.active && this.owlbarkState !== 'defeated') this.playOwlbarkAnimation('idle')
    })
    if (this.owlbarkHealth === 0) {
      this.finishOwlbark()
    } else {
      this.owlbarkState = 'recovery'
      this.owlbarkStateUntil = this.time.now + 850
    }
  }
  finishOwlbark() {
    if (this.progress.owlbarkDefeated) return
    this.owlbarkState = 'defeated'
    this.owlbark.body.enable = false
    this.owlbarkWarning.setVisible(false)
    this.owlbarkPoundWarning.setVisible(false)
    this.owlbarkWarningText.setVisible(false)
    this.owlbarkHealthBack.setVisible(false)
    this.owlbarkHealthFill.setVisible(false)
    this.owlbarkHealthLabel.setVisible(false)
    this.progress.owlbarkDefeated = true
    this.progress.owlbarkCrest = true
    this.owlbarkDefeatAnimationComplete = false
    saveProgress(this.progress)
    this.playOwlbarkAnimation('defeat', () => {
      this.owlbarkDefeatAnimationComplete = true
      this.owlbark.setVisible(false)
      this.toast('Owlbark defeated! You earned the Owlbark Crest.')
    })
  }
  createDataDocksBoss(){
    if(this.level.id!=='docks'||!this.docksBossPhase||this.progress.docksBossDefeated)return
    const x=this.level.bossX,y=405
    this.docksBossX=x
    this.docksBossStartX=this.level.bossArenaStart+60
    this.docksBossHealth=10
    this.docksBossMaxHealth=10
    this.docksBossFightActive=false
    this.docksBossEncounterStarted=false
    this.docksBossIntroOpen=false
    this.docksBossRound=0
    this.docksBossArt=this.add.container(x,y).setScale(1.35).setDepth(12)
    const art=this.add.graphics()
    // Temporary pixel-art Data Kraken: a deep-water cargo beast with a plated
    // hull, crane-like horns, porthole eyes, and segmented tentacles.
    art.fillStyle(0x102e3d).fillTriangle(-49,-39,-69,-70,-31,-58).fillTriangle(49,-39,69,-70,31,-58)
    art.fillStyle(0x132b38).fillTriangle(-50,15,-80,43,-37,31).fillTriangle(-29,26,-50,63,-12,37)
    art.fillTriangle(4,29,20,67,31,29).fillTriangle(36,19,72,51,47,8)
    art.fillStyle(0x174d5a).fillEllipse(0,-12,112,85)
    art.fillStyle(0x236c70).fillEllipse(0,-15,94,63)
    art.fillStyle(0x72a98a).fillRect(-36,-37,17,5).fillRect(18,-38,19,5).fillRect(-44,-6,8,4).fillRect(37,-5,8,4)
    art.fillStyle(0x102b34).fillRect(-31,-21,22,20).fillRect(9,-21,22,20)
    art.fillStyle(0x9be3c2).fillRect(-26,-17,12,10).fillRect(14,-17,12,10)
    art.fillStyle(0x12303b).fillRect(-23,-14,7,7).fillRect(17,-14,7,7)
    art.fillStyle(0xe1b85d).fillRect(-6,-31,12,29).fillRect(-13,-7,26,9)
    art.fillStyle(0x75d3c2).fillRect(-4,-25,8,17).fillStyle(0xd8f2ad).fillRect(-2,-21,4,9)
    art.fillStyle(0x31464a).fillRect(-40,14,80,8).fillStyle(0x95a171).fillRect(-30,11,17,4).fillRect(12,12,18,4)
    this.docksBossArt.add(art)
    this.docksBossName=this.add.text(x,y-108,'THE DATA KRAKEN',{fontFamily:'monospace',fontSize:'12px',fontStyle:'bold',color:'#d8fff1',backgroundColor:'#153440',padding:{x:6,y:4}})
      .setOrigin(.5).setDepth(13)
    this.docksBossAttackEffect=this.add.graphics().setDepth(11).setVisible(false)
    this.docksBossAttackIndex=0
    this.docksBossTrigger=this.add.rectangle(x,y-4,122,116,0x000000,0).setVisible(false)
    this.physics.add.existing(this.docksBossTrigger,true)
    this.docksBossHealthLabel=this.add.text(0,0,'DATA KRAKEN  10/10',{
      fontFamily:'monospace',fontSize:'13px',fontStyle:'bold',color:'#dcfff2',backgroundColor:'#153440',padding:{x:7,y:3},
    }).setOrigin(.5).setScrollFactor(0).setDepth(211).setVisible(false)
    this.docksBossHealthBack=this.add.rectangle(0,0,320,15,0x1d303b).setOrigin(0,.5).setScrollFactor(0).setDepth(211).setVisible(false)
      .setStrokeStyle(2,0x8fd7c0)
    this.docksBossHealthFill=this.add.rectangle(0,0,316,9,0x32c4ad).setOrigin(0,.5).setScrollFactor(0).setDepth(212).setVisible(false)
    this.docksBossBanner=this.add.text(0,0,'',{fontFamily:'monospace',fontSize:'16px',fontStyle:'bold',color:'#ffe58a',backgroundColor:'#153440',padding:{x:10,y:5}})
      .setOrigin(.5).setScrollFactor(0).setDepth(220).setVisible(false)
    this.layoutDataDocksBossUI()
    this.scale.on('resize',this.layoutDataDocksBossUI,this)
    this.physics.add.overlap(this.player,this.docksBossTrigger,()=>this.startDataDocksBossEncounter())
  }
  createDocksRegularExit(){
    const x=this.level.regularExitX
    this.challenge=this.add.rectangle(x,425,44,100,0x67cc82).setStrokeStyle(3,0x276341).setDepth(1)
    this.docksRegularExitLabel=this.add.text(x,390,'EXIT',{fontFamily:'monospace',fontSize:'12px',color:'#ffffff'}).setOrigin(.5).setDepth(2)
    this.physics.add.existing(this.challenge,true)
    this.physics.add.overlap(this.player,this.challenge,()=>this.finishLevel())
  }
  createDocksFinalGate(){
    const x=this.level.finalGateX
    const open=this.progress.docksBossDefeated===true
    this.docksFinalGate=this.add.rectangle(x,425,48,110,open?0x67cc82:0x29464b)
      .setStrokeStyle(4,open?0x276341:0x84c9c2).setDepth(2)
    this.docksFinalGateLabel=this.add.text(x,385,open?'OPEN':'FINAL GATE',{
      fontFamily:'monospace',fontSize:'11px',fontStyle:'bold',color:'#ffffff',align:'center',
    }).setOrigin(.5).setDepth(3)
    this.physics.add.existing(this.docksFinalGate,true)
    this.docksFinalGate.body.enable=!open
    this.physics.add.overlap(this.player,this.docksFinalGate,()=>this.finishLevel())
  }
  lockDocksBossArenaEntrance(){
    if(this.level.id!=='docks'||!this.docksBossPhase)return
    const start=this.level.bossArenaStart
    this.cameras.main.setBounds(start,0,this.level.length-start,540)
    this.cameras.main.setScroll(start,0)
    this.cameras.main.startFollow(this.player,true,.12,.08,-120,70)
    this.player.body.setCollideWorldBounds(true)
    if(this.docksArenaEntranceWall?.active)return
    this.docksArenaEntranceWall=this.add.rectangle(start,270,20,540,0x000000,0).setVisible(false)
    this.physics.add.existing(this.docksArenaEntranceWall,true)
    this.physics.add.collider(this.player,this.docksArenaEntranceWall)
  }
  enterDocksBossArena(){
    if(this.level.id!=='docks'||this.docksBossPhase||this.progress.docksBossDefeated)return
    this.docksBossPhase=true
    this.challenge?.destroy();this.challenge=null
    this.docksRegularExitLabel?.destroy();this.docksRegularExitLabel=null
    this.respawnX=this.level.bossArenaStart+60
    this.player.body.reset(this.respawnX,420)
    this.player.body.setVelocity(0,0)
    this.lockDocksBossArenaEntrance()
    this.createDocksFinalGate()
    this.createDataDocksBoss()
    this.toast('The Kraken stirs beyond the final dock!')
  }
  layoutDataDocksBossUI(){
    if(!this.docksBossHealthBack?.active)return
    const width=Math.max(170,Math.min(340,this.scale.width-48))
    const left=(this.scale.width-width)/2
    this.docksBossHealthLabel.setPosition(this.scale.width/2,18)
    this.docksBossHealthBack.setPosition(left,43).setSize(width,15)
    this.docksBossHealthFill.setPosition(left+2,43).setSize(Math.max(0,(width-4)*(this.docksBossHealth/this.docksBossMaxHealth)),9)
    this.docksBossBanner.setPosition(this.scale.width/2,105)
  }
  startDataDocksBossEncounter(){
    if(this.level.id!=='docks'||!this.docksBossPhase||this.progress.docksBossDefeated||this.docksBossEncounterStarted||this.gameOver)return
    this.docksBossEncounterStarted=true
    this.docksBossFightActive=true
    this.docksBossIntroOpen=true
    this.lifeLimit=5
    this.lives=5
    this.updateLivesHud()
    this.docksBossHealthLabel.setText(`DATA KRAKEN  ${this.docksBossHealth}/${this.docksBossMaxHealth}`).setVisible(true)
    this.docksBossHealthBack.setVisible(true)
    this.docksBossHealthFill.setVisible(true)
    this.docksBossBanner.setText('FINAL ENCOUNTER — DATA KRAKEN!').setVisible(true)
    this.layoutDataDocksBossUI()
    this.player.body.setVelocity(0,0)
    this.physics.world.pause()
    this.tweens.add({targets:this.docksBossArt,scaleX:1.08,yoyo:true,duration:150,repeat:2})
    this.time.delayedCall(1100,()=>{
      if(!this.docksBossFightActive||this.gameOver)return
      this.docksBossIntroOpen=false
      this.docksBossBanner.setVisible(false)
      this.physics.world.resume()
      this.askDataDocksBossQuestion()
    })
  }
  askDataDocksBossQuestion(){
    if(!this.docksBossFightActive||this.gameOver||this.heroDeathPending||this.progress.docksBossDefeated)return
    const question=this.nextDocksBossQuestion()
    if(!question)return
    this.docksBossRound+=1
    const patterns=['TENTACLE SWEEP','ANCHOR SLAM','INK SURGE']
    const pattern=patterns[this.docksBossAttackIndex++%patterns.length]
    const effect=this.docksBossAttackEffect
    effect.clear().setAlpha(1).setScale(1).setAngle(0).setVisible(true)
    if(pattern==='TENTACLE SWEEP'){
      effect.lineStyle(18,0x258c9a,.88).lineBetween(-130,18,105,-105)
      effect.lineStyle(6,0x8ef0dc,.95).lineBetween(-118,13,96,-98)
      effect.fillStyle(0xd6fff0,1).fillTriangle(94,-104,116,-116,108,-91)
      effect.setPosition(this.docksBossX-185,372)
    }else if(pattern==='ANCHOR SLAM'){
      effect.fillStyle(0x122d3d,.95).fillRect(-15,-110,30,116)
      effect.fillStyle(0x64cfc7,1).fillRect(-9,-104,8,96)
      effect.fillStyle(0xd5f5cf,1).fillRect(-7,-98,3,32)
      effect.fillStyle(0x1c4b59,1).fillTriangle(-30,5,30,5,0,55)
      effect.setPosition(this.docksBossX-85,357)
    }else{
      effect.fillStyle(0x12394b,.82).fillEllipse(0,0,190,76)
      effect.fillStyle(0x1b6773,.8).fillCircle(-56,-4,22).fillCircle(-17,-19,30).fillCircle(29,-6,25).fillCircle(63,-19,18)
      effect.fillStyle(0x8be6d2,.9).fillCircle(-43,-10,4).fillCircle(15,-16,5).fillCircle(52,-4,3)
      effect.setPosition(this.docksBossX-110,382)
    }
    this.docksBossBanner.setText(`ATTACK ${this.docksBossRound} — ${pattern}`).setVisible(true)
    const attackTween=pattern==='TENTACLE SWEEP'
      ? {targets:[this.docksBossArt,effect],x:`+=70`,angle:{from:-5,to:5},duration:390,yoyo:true,repeat:1}
      : pattern==='ANCHOR SLAM'
        ? {targets:[this.docksBossArt,effect],y:'+=26',angle:{from:0,to:-3},duration:230,yoyo:true,repeat:1}
        : {targets:[this.docksBossArt,effect],scaleX:{from:1.35,to:1.48},alpha:{from:1,to:.72},duration:280,yoyo:true,repeat:1}
    this.tweens.add({...attackTween,onComplete:()=>{
      if(!this.docksBossFightActive||this.gameOver||this.heroDeathPending)return
      effect.setVisible(false)
      this.docksBossArt.setPosition(this.docksBossX,405).setAngle(0).setScale(1.35).setAlpha(1)
      this.docksBossBanner.setVisible(false)
      this.showChallenge(question.question,question.choices,question.correct,()=>this.damageDataDocksBoss(),{
        explanation:question.explanation,
        onIncorrect:()=>this.damagePlayerInDataDocksBossFight(),
        advanceOnIncorrect:true,
        onIncorrectContinue:()=>{
          this.physics.world.resume()
          this.askDataDocksBossQuestion()
        },
      })
    }})
  }
  damageDataDocksBoss(){
    if(!this.docksBossFightActive||this.progress.docksBossDefeated)return
    this.docksBossHealth=Math.max(0,this.docksBossHealth-1)
    this.layoutDataDocksBossUI()
    this.docksBossHealthLabel.setText(`DATA KRAKEN  ${this.docksBossHealth}/${this.docksBossMaxHealth}`)
    this.tweens.add({targets:this.docksBossArt,alpha:.35,yoyo:true,duration:100,repeat:1})
    if(this.docksBossHealth===0){this.finishDataDocksBoss();return}
    this.docksBossBanner.setText('HIT! PREPARE FOR THE NEXT ATTACK').setVisible(true)
    this.time.delayedCall(550,()=>{
      if(!this.docksBossFightActive||this.gameOver)return
      this.docksBossBanner.setVisible(false)
      this.askDataDocksBossQuestion()
    })
  }
  damagePlayerInDataDocksBossFight(){
    if(!this.docksBossFightActive||this.gameOver||this.heroDeathPending)return
    this.lives=Math.max(0,this.lives-1)
    this.updateLivesHud()
    if(this.lives===0){
      this.heroDeathPending=true
      this.heroSpecialQueue=[]
      this.physics.world.pause()
      this.playHeroSpecialAnimation('hero-hurt',()=>this.playHeroSpecialAnimation('hero-death',()=>this.showGameOver()))
    }else this.playHeroSpecialAnimation('hero-hurt')
  }
  finishDataDocksBoss(){
    if(this.progress.docksBossDefeated)return
    this.docksBossFightActive=false
    this.docksBossEncounterStarted=false
    this.docksBossIntroOpen=false
    this.docksBossTrigger.body.enable=false
    this.docksBossArt.setVisible(false)
    this.docksBossName.setVisible(false)
    this.docksBossHealthLabel.setText('DATA KRAKEN DEFEATED').setColor('#ffe58a')
    this.docksBossHealthFill.setSize(0,9)
    this.docksBossBanner.setText('FINAL BOSS DEFEATED — THE GATE IS OPEN!').setVisible(true)
    this.docksFinalGate?.setFillStyle(0x67cc82).setStrokeStyle(4,0x276341)
    this.docksFinalGate?.body?.enable&&(this.docksFinalGate.body.enable=false)
    this.docksFinalGateLabel?.setText('OPEN').setColor('#d9ffe2')
    this.progress.docksBossDefeated=true
    this.progress.completedLevels=[...new Set([...this.progress.completedLevels,'docks'])]
    this.progress.masteredLevels=[...new Set([...this.progress.masteredLevels,'docks'])]
    this.progress.mapNode='docks'
    saveProgress(this.progress)
    this.recordChallenge('docks:boss')
    this.levelDone=true
    this.returningToMap=false
    this.physics.world.pause()
    this.playHeroSpecialAnimation('hero-victory',()=>{
      this.docksBossBanner.setVisible(false)
      this.showDocksBossVictoryScreen()
    })
  }
  showDocksBossVictoryScreen(alreadyDefeated=false){
    this.levelDone=true
    this.completionPanel=this.add.rectangle(0,0,560,205,0x09243a,.97).setStrokeStyle(4,0x74e5d4).setScrollFactor(0).setDepth(390)
    this.notice.setText(alreadyDefeated?'FINAL VICTORY!\nThe Data Kraken has already been defeated.':'FINAL VICTORY!\nThe Data Kraken is defeated. CodeQuest is complete!')
      .setDepth(391).setVisible(true)
    this.returnButton=this.add.text(0,0,'RETURN TO WORLD MAP',{fontFamily:'monospace',fontSize:'15px',fontStyle:'bold',color:'#ffffff',backgroundColor:'#237b73',padding:{x:16,y:10}})
      .setOrigin(.5).setScrollFactor(0).setDepth(392).setInteractive({useHandCursor:true})
    this.returnButton.on('pointerdown',pointer=>{pointer.event?.preventDefault?.();this.returnToWorldMap()})
    this.layoutCompletionUI()
    this.scale.on('resize',this.layoutCompletionUI,this)
    this.input.keyboard?.once('keydown-ENTER',()=>this.returnToWorldMap())
  }
  restartDataDocksBossFight(){
    if(this.level?.id!=='docks'||!this.docksBossPhase||!this.docksBossFightActive||!this.gameOver)return
    this.input.keyboard?.off('keydown-ENTER',this.gameOverEnterHandler)
    this.scale.off('resize',this.layoutGameOverUI,this)
    this.gameOverPanel?.destroy();this.gameOverText?.destroy();this.restartButton?.destroy()
    this.gameOverPanel=null;this.gameOverText=null;this.restartButton=null
    this.gameOver=false
    this.heroDeathPending=false
    this.heroSpecialQueue=[];this.heroSpecialPlaying=false;this.heroSpecialKey=null;this.heroSpecialCallbacks=[]
    this.docksBossHealth=this.docksBossMaxHealth
    this.docksBossRound=0
    this.lifeLimit=5;this.lives=5;this.updateLivesHud()
    this.docksBossEncounterStarted=true
    this.docksBossFightActive=true
    this.docksBossTrigger.body.enable=true
    this.docksFinalGate?.setFillStyle(0x29464b).setStrokeStyle(4,0x84c9c2)
    if(this.docksFinalGate?.body)this.docksFinalGate.body.enable=true
    this.docksFinalGateLabel?.setText('FINAL GATE').setColor('#ffffff')
    this.docksBossArt.setVisible(true).setAlpha(1).setScale(1.35).setAngle(0).setPosition(this.docksBossX,405)
    this.docksBossName.setVisible(true)
    this.docksBossHealthLabel.setColor('#dcfff2').setText(`DATA KRAKEN  ${this.docksBossHealth}/${this.docksBossMaxHealth}`).setVisible(true)
    this.docksBossHealthBack.setVisible(true);this.docksBossHealthFill.setVisible(true)
    this.layoutDataDocksBossUI()
    this.player.body.reset(this.docksBossStartX,420);this.player.body.setVelocity(0,0)
    this.physics.world.resume()
    this.playHeroAnimation('hero-idle')
    this.toast('Boss fight restarted. Answer carefully!')
    this.time.delayedCall(450,()=>this.askDataDocksBossQuestion())
  }
  playHeroAnimation(key) {
    if (this.heroSpecialPlaying) return
    if (this.heroAnimationKey === key) return
    this.heroAnimationKey = key
    this.heroSprite.play(key)
  }
  playHeroSpecialAnimation(key, onComplete = () => {}) {
    const queued = this.heroSpecialQueue.find(entry => entry.key === key)
    if (this.heroSpecialPlaying && this.heroSpecialKey === key) {
      this.heroSpecialCallbacks.push(onComplete)
      return
    }
    if (queued) {
      queued.callbacks.push(onComplete)
      return
    }
    this.heroSpecialQueue.push({ key, callbacks: [onComplete] })
    this.startNextHeroSpecialAnimation()
  }
  startNextHeroSpecialAnimation() {
    if (this.heroSpecialPlaying || !this.heroSpecialQueue.length) return
    const next = this.heroSpecialQueue.shift()
    this.heroSpecialPlaying = true
    this.heroSpecialKey = next.key
    this.heroSpecialCallbacks = next.callbacks
    this.heroAnimationKey = next.key
    this.heroSprite.play(next.key)
  }
  onHeroAnimationComplete(animation) {
    if (animation.key === 'hero-land') this.heroLanding = false
    if (!this.heroSpecialPlaying || animation.key !== this.heroSpecialKey) return
    const callbacks = this.heroSpecialCallbacks
    this.heroSpecialPlaying = false
    this.heroSpecialKey = null
    this.heroSpecialCallbacks = []
    this.heroAnimationKey = null
    callbacks.forEach(callback => callback())
    this.startNextHeroSpecialAnimation()
  }
  create() {

    // Reset gameplay state every time this level is entered.
    this.levelDone = false
    this.returningToMap = false
    this.puzzleOpen = false
    this.dialogOpen = false
    this.challengeFn = null
    this.challengeWrongFn = null
    this.activeBlock = null
    this.respawnX = null
    this.lives = MAX_LIVES
    this.lifeLimit = MAX_LIVES
    this.gameOver = false
    this.heroDeathPending = false

    this.level = LEVELS[this.levelIndex]
    this.respawnX = this.level.spawn
    this.respawnY = 400
    this.fallDamageLocked = false
    this.progress = loadProgress()
    this.docksBossPhase=this.level.id==='docks'&&(
      isLevelMastered(this.progress,'docks')||this.progress.docksBossDefeated===true
    )
    if(this.docksBossPhase&&!this.progress.docksBossDefeated){
      this.respawnX=this.level.bossArenaStart+60
    }
    // Guard at the scene boundary so direct starts cannot bypass map locks.
    if (!isLevelUnlocked(this.progress, this.levelIndex)) {
      this.scene.start('WorldMapScene')
      return
    }
    this.createHeroAnimations()
    this.createVillageMonsterAnimations()
    this.createPythonPeaksMonsterAnimations()
    this.createMosslightMonsterAnimations()
    this.physics.world.resume()
    this.input.keyboard?.addCapture(['UP','DOWN','LEFT','RIGHT','SPACE'])
    this.physics.world.setBounds(0, 0, this.level.length, 700)
    this.cameras.main.setBounds(0, 0, this.level.length, 500)
    this.cameras.main.setBackgroundColor(this.level.sky)
    this.drawBackground()
    if(this.level.id==='village') this.createVillagePlatformTextures()
    if(this.level.id==='peaks') this.createPythonPeaksPlatformTextures()
    this.platforms = this.physics.add.staticGroup()
    this.addPlatform(this.level.length / 2, 484, this.level.length, 72, this.level.ground)
    // Gaps are real holes in the ground; platforms sit above the ground line.
    for (const [i,[x,y,w]] of this.level.platforms.entries()) {
        const style=this.level.id==='peaks' ? ['icy-stone','wood','snowy-rock'][i%3]
          : ['stone','wood','earth'][i%3]
      this.addPlatform(x + w/2, y, w, 24, this.level.accent, style)
    }
    this.blocks = this.physics.add.staticGroup()
    this.level.blocks.forEach(([x,y]) => {
      const block = this.add.rectangle(x,y,38,38,0xefad43).setStrokeStyle(3,0x70452c)
      this.physics.add.existing(block, true); block.body.setSize(38,38); this.blocks.add(block)
      block.setData('used', false)
      this.add.text(x,y-7,'?',{fontFamily:'monospace',fontSize:'22px',color:'#fff6c7'}).setOrigin(.5).setDepth(4)
    })
    // Remove ground pieces beneath each gap.
    // Ground segment colliders aligned to the authored gaps.
    this.platforms.clear(true, true)
    let cursor = 0
    for (const [left,right] of [...this.level.gaps, [this.level.length,this.level.length]]) {
      if (left > cursor) this.addPlatform((cursor+left)/2, 484, left-cursor, 72, this.level.ground)
      cursor = right
    }
    // Restore authored ledges after rebuilding the ground. Artwork stays
    // separate, while each ledge keeps its authored position and 24px body.
    if(this.level.id==='village'||this.level.id==='peaks'||this.level.id==='mosslight'){
      for(const [i,[x,y,w]] of this.level.platforms.entries()){
        const style=this.level.id==='peaks' ? ['icy-stone','wood','snowy-rock'][i%3]
          : this.level.id==='mosslight' ? ['mossy-stone','ancient-stone','wood'][i%3]
            : ['stone','wood','earth'][i%3]
        const platform=this.addPlatform(x+w/2,y,w,24,this.level.accent,style)
        if(this.level.id==='peaks'&&[0,3,6,9].includes(i))platform.setData('slipperyIce',true)
      }
    }
    if(this.level.id==='docks'){
      for(const [x,y,w,style] of [
        [3670,390,190,'docks-stone'],[3950,345,170,'docks-metal'],
        [4200,390,190,'docks-stone'],[4660,385,180,'docks-metal'],
      ])this.addPlatform(x,y,w,24,this.level.accent,style)
    }
    if(this.level.id==='mosslight')this.drawMosslightVillageStructures()
    if(this.level.id==='village') this.drawBytewoodPits()
    if(this.level.id==='peaks') this.drawPythonPeaksPits()
    if(this.level.id==='village') this.createVillageThorns()
    if(this.level.id==='peaks') this.createPythonPeaksHazards()
    if(this.level.id==='mosslight') this.createMosslightHazards()
    this.player = this.add.container(this.docksBossPhase?this.level.bossArenaStart+60:this.level.spawn, 420)
    this.heroSprite = this.add.sprite(0,0,'hero-idle').setOrigin(.5, .5)
    this.player.add(this.heroSprite); this.physics.add.existing(this.player)
    this.player.body.setSize(22,31).setOffset(-11,-16).setCollideWorldBounds(false).setMaxVelocity(320,900).setDragX(1250)
    this.heroAnimationKey = null
    this.heroLanding = false
    this.playerWasAirborne = false
    this.heroSpecialQueue = []
    this.heroSpecialPlaying = false
    this.heroSpecialKey = null
    this.heroSpecialCallbacks = []
    this.playHeroAnimation('hero-idle')
    this.heroSprite.on('animationcomplete-hero-land', () => { this.heroLanding = false })
    this.heroSprite.on('animationcomplete', this.onHeroAnimationComplete, this)
    this.physics.add.collider(this.player, this.platforms)
    this.physics.add.collider(this.player, this.blocks, (player, block) => this.hitBlock(block), null, this)
    this.cameras.main.startFollow(this.player, true, .12, .08, -120, 70)
    this.cameras.main.setDeadzone(180, 120)
    this.cameras.main.setRoundPixels(true)
    this.coins = this.physics.add.staticGroup()
    this.level.coinRows.forEach(([x,y,count]) => { for(let i=0;i<count;i++) { const coin=this.add.circle(x+i*30,y,9,0xffdc62).setStrokeStyle(2,0x9b672e); this.physics.add.existing(coin,true); this.coins.add(coin) } })
    this.physics.add.overlap(this.player,this.coins,(_p,coin)=>{ if(!coin.active)return; coin.destroy(); this.progress.coins=(this.progress.coins||0)+1; saveProgress(this.progress); this.playHeroSpecialAnimation('hero-collect') })
    this.enemies = this.physics.add.group({allowGravity:true})
    // Village and Mosslight regular monsters are run-scoped: saved defeated
    // indexes remain in progress, but never hide enemies on a fresh visit.
    this.defeatedMonsters = new Set(['village','mosslight'].includes(this.level.id) ? [] : (this.progress.monsterProgress[this.level.id] || []))
    const activeEnemyXs=this.level.id==='docks'&&this.docksBossPhase?[]:this.level.enemyXs
    activeEnemyXs.forEach((x,i)=>{
      if(!['village','mosslight'].includes(this.level.id)&&this.defeatedMonsters.has(i))return
      const monsterType=this.level.id==='village'?this.level.monsterTypes[i]:this.level.id==='peaks'?PEAKS_MONSTER_TYPES[i]:this.level.id==='mosslight'?MOSSLIGHT_MONSTER_TYPES[i]:'forest-slime'
      const shadow=this.level.id==='village'||this.level.id==='mosslight'
        ? this.add.ellipse(x,451,52,12,0x171b1b,.28).setDepth(9)
        : null
      const e=this.level.id==='village'||this.level.id==='peaks'
        ? this.add.sprite(x,450,`${monsterType}-idle-sheet`).setOrigin(.5,1).setScale(.96).setDepth(10).setVisible(true)
        : this.add.rectangle(x,432,30,30,i%2?0x8e5fb7:0xd75a55).setStrokeStyle(3,0x512d38)
      if(this.level.id==='mosslight'){
        // Keep the former 30x30 display object as the invisible physics anchor;
        // its visible art stays separate and replaceable.
        e.setVisible(false)
        const visual=monsterType==='lumen-capling'
          ? this.add.sprite(x,450,'lumen-capling-idle-sheet').setOrigin(.5,1).setScale(.96).setDepth(10)
          : this.createMosslightMonsterPlaceholder(monsterType,x,450)
        e.setData('visualX',x).setData('visualY',450).setData('monsterVisual',visual)
      }
      if(shadow){
        e.setData('groundShadow',shadow)
        e.once('destroy',()=>{
          shadow.destroy()
          e.getData('monsterVisual')?.destroy()
        })
      }
      this.physics.add.existing(e)
      this.enemies.add(e)
      e.body.setAllowGravity(false).setImmovable(true).setVelocity(0,0)
      // The visible monster stays small; its tall body prevents jumping over it.
      e.body.setSize(30,500)
      e.setData('alive',true);e.setData('monsterIndex',i);e.setData('battleOpen',false)
      if(this.level.id==='village'||this.level.id==='peaks'||this.level.id==='mosslight'){
        e.setData('monsterType',monsterType)
        if(this.level.id==='village')this.playVillageMonsterAnimation(e,'idle')
        else if(this.level.id==='peaks')this.playPythonPeaksMonsterAnimation(e,'idle')
        else this.playMosslightMonsterAnimation(e,'idle')
      }
    })
    this.physics.add.collider(this.player,this.enemies,(_p,e)=>{
      if(!e.getData('alive')||e.getData('battleOpen')||this.puzzleOpen||this.gameOver)return
      e.setData('battleOpen',true)
      if(this.level.id==='village')this.playVillageMonsterAnimation(e,'attack',()=>{
        if(e.active&&e.getData('alive'))this.playVillageMonsterAnimation(e,'idle')
      })
      else if(this.level.id==='peaks')this.playPythonPeaksMonsterAnimation(e,'attack',()=>{
        if(e.active&&e.getData('alive'))this.playPythonPeaksMonsterAnimation(e,'idle')
      })
      else if(this.level.id==='mosslight')this.playMosslightMonsterAnimation(e,'attack',()=>{
        if(e.active&&e.getData('alive'))this.playMosslightMonsterAnimation(e,'idle')
      })
      const monsterIndex=e.getData('monsterIndex')
      const question=this.nextWorldQuestion(this.level.id)
      this.showChallenge(question.question,question.choices,question.correct,()=>this.defeatMonster(e),{
        onIncorrect:()=>this.loseLifeToMonster(monsterIndex),
        explanation:question?.explanation,
      })
    },null,this)
    if(this.level.id==='docks'){
      if(this.docksBossPhase){
        this.lockDocksBossArenaEntrance()
        this.createDocksFinalGate()
      }
      else this.createDocksRegularExit()
    }else{
      const exitX=this.level.id==='village'?this.level.length-60:this.level.length-180
      this.challenge = this.add.rectangle(exitX,425,44,100,0x67cc82).setStrokeStyle(3,0x276341).setDepth(1)
      this.add.text(exitX,390,'EXIT',{fontFamily:'monospace',fontSize:'12px',color:'#ffffff'}).setOrigin(.5).setDepth(2)
      this.physics.add.existing(this.challenge,true)
      this.physics.add.overlap(this.player,this.challenge,()=>this.finishLevel())
    }
    this.createCheckpoints()
    this.add.text(16,14,this.level.name,{fontFamily:'monospace',fontSize:'17px',color:'#ffffff',backgroundColor:'#233746',padding:{x:8,y:5}}).setScrollFactor(0).setDepth(100)
    this.hud=this.add.text(16,52,'← → / A D move   SPACE / ↑ jump   E challenge',{fontFamily:'monospace',fontSize:'12px',color:'#ffffff',backgroundColor:'#233746',padding:{x:7,y:5}}).setScrollFactor(0).setDepth(100)
    this.livesHud=this.add.text(16,82,'',{fontFamily:'monospace',fontSize:'22px',color:'#ff5264',backgroundColor:'#18232f',padding:{x:8,y:4}}).setScrollFactor(0).setDepth(101)
    this.updateLivesHud()
    this.scale.on('resize',this.layoutChallengeUI,this)
    this.notice=this.add.text(400,265,'',{fontFamily:'monospace',fontSize:'17px',color:'#fff4c0',backgroundColor:'#18232f',padding:{x:14,y:10},align:'center'}).setOrigin(.5).setScrollFactor(0).setDepth(300).setVisible(false)
    this.dialogOpen=false; this.puzzleOpen=false
    this.space=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE)
    this.up=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.UP)
    this.eKey=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.E)
    this.challengeConfirmKey=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER)
    this.keys=this.input.keyboard?.addKeys({a:'A',d:'D',left:'LEFT',right:'RIGHT',one:'ONE',two:'TWO',three:'THREE'})
    this.touch={left:false,right:false,jump:false}
    this.addTouchControls()
    this.input.on('pointerdown',()=>this.game.canvas.focus())
    this.game.canvas.setAttribute('tabindex','0')
    this.physics.add.overlap(this.player,this.checkpoints,(_player,checkpoint)=>this.activateCheckpoint(checkpoint),null,this)
    if(this.level.id==='village'){
      this.physics.add.overlap(this.player,this.thornBodies,(_player,thorn)=>this.hitThornPatch(thorn),null,this)
    }else if(this.level.id==='peaks'){
      this.physics.add.overlap(this.player,this.pythonPeaksSpikeBodies,(_player,spike)=>this.hitPythonPeaksSpike(spike),null,this)
      this.physics.add.overlap(this.player,this.pythonPeaksIcicles,(_player,icicle)=>this.hitPythonPeaksIcicle(icicle),null,this)
    }else if(this.level.id==='mosslight'){
      this.physics.add.overlap(this.player,this.mosslightFallingHazards,(_player,hazard)=>this.hitMosslightFallingHazard(hazard),null,this)
      this.physics.add.overlap(this.player,this.mosslightSporeBody,()=>this.hitMosslightSpores(),null,this)
    }
    this.createOwlbark()
    if(this.level.id==='docks'){
      if(this.progress.docksBossDefeated){
        this.levelDone=true
        this.time.delayedCall(0,()=>this.showDocksBossVictoryScreen(true))
      }else if(this.docksBossPhase)this.createDataDocksBoss()
    }
  }
  drawBackground(){
    if(this.level.id==='village'){
      this.drawBytewoodBackground()
      return
    }
    if(this.level.id==='peaks'){
      this.drawPythonPeaksBackground()
      return
    }
    if(this.level.id==='mosslight'){
      this.drawMosslightBackground()
      return
    }
    const g=this.add.graphics().setDepth(-10); g.fillStyle(this.level.accent,.28)
    for(let i=0;i<this.level.length;i+=260){g.fillCircle(i+75,110+(i%3)*28,45);g.fillCircle(i+130,130+(i%2)*26,32)}
    // Silhouette scenery made from original low-resolution geometric forms.
    const colors=[0x527a69,0x466a62,0x365c5c]
    for(let x=0,i=0;x<this.level.length;x+=210,i++){g.fillStyle(colors[i%3],.58);g.fillTriangle(x,455,x+100,250+(i%3)*38,x+200,455)}
    if(this.level.id==='docks')this.drawDataDocksBossBackground()
  }
  createCheckpoints(){
    const points=this.level.checkpoints||[{x:this.level.checkpoint,respawnX:this.level.checkpoint+30}]
    this.checkpoints=this.physics.add.staticGroup()
    this.activeCheckpoint=null
    for(const point of points){
      const marker=this.add.rectangle(point.x,430,15,100,0xf3de82).setStrokeStyle(3,0x765e38).setDepth(6)
      this.physics.add.existing(marker,true)
      this.checkpoints.add(marker)
      marker.setData('respawnX',point.respawnX)
      marker.setData('baseColor',0xf3de82)
      this.add.text(point.x,395,'⚑',{fontFamily:'monospace',fontSize:'20px',color:'#fff4c0'}).setOrigin(.5).setDepth(6)
    }
  }
  activateCheckpoint(checkpoint){
    if(this.activeCheckpoint===checkpoint)return
    this.activeCheckpoint=checkpoint
    this.respawnX=checkpoint.getData('respawnX')
    this.checkpoints.getChildren().forEach(marker=>marker.setFillStyle(marker===checkpoint?0x72d68b:marker.getData('baseColor')))
    this.toast('Checkpoint reached!')
  }
  drawBytewoodBackground(){
    const layers=[
      {key:'bytewood-far-bg',y:-40,scrollX:.12,scrollY:.08,depth:-30},
      {key:'bytewood-mid-bg',y:-5,scrollX:.38,scrollY:.28,depth:-20},
      {key:'bytewood-foreground-bg',y:47,scrollX:.65,scrollY:.62,depth:-12},
    ]
    for(const layer of layers){
      this.add.tileSprite(0,layer.y,this.level.length,362,layer.key)
        .setOrigin(0,0)
        .setScrollFactor(layer.scrollX,layer.scrollY)
        .setDepth(layer.depth)
    }
  }
  drawPythonPeaksBackground(){
    const layers=[
      {key:'python-peaks-far-bg',y:-85,scrollX:.12,scrollY:.08,depth:-30},
      {key:'python-peaks-mid-bg',y:-5,scrollX:.38,scrollY:.28,depth:-20},
      {key:'python-peaks-foreground-bg',y:86,scrollX:.65,scrollY:.62,depth:-12},
    ]
    for(const layer of layers){
      this.add.tileSprite(0,layer.y,this.level.length,362,layer.key)
        .setOrigin(0,0)
        .setScrollFactor(layer.scrollX,layer.scrollY)
        .setDepth(layer.depth)
    }
  }
  drawMosslightBackground(){
    const layers=[
      {key:'mosslight-far-panorama',scrollX:.12,depth:-30},
      {key:'mosslight-mid-panorama',scrollX:.38,depth:-20},
      {key:'mosslight-foreground-panorama',scrollX:.68,depth:-11},
    ]
    for(const layer of layers){
      this.add.image(0,0,layer.key)
        .setOrigin(0,0)
        .setScrollFactor(layer.scrollX,0)
        .setDepth(layer.depth)
    }
  }
  drawDataDocksBossBackground(){
    const start=this.level.bossArenaStart,length=this.level.length
    const base=this.add.graphics().setDepth(-9)
    base.fillGradientStyle(0x071b35,0x071b35,0x0b3651,0x103f58,1).fillRect(start,0,length-start,540)
    const farFactor=.12,midFactor=.38,frontFactor=.68
    const farStart=start*farFactor,midStart=start*midFactor,frontStart=start*frontFactor
    const far=this.add.graphics().setScrollFactor(farFactor,.08).setDepth(-8)
    far.fillStyle(0x164565,.72)
    for(let x=farStart;x<farStart+length-start;x+=360){
      far.fillEllipse(x+150,175+(x%3)*12,290,160)
      far.fillStyle(0x1a5870,.75).fillEllipse(x+305,285,260,120)
      far.fillStyle(0x164565,.72)
    }
    far.fillStyle(0x74d5d0,.25)
    for(let x=farStart+95;x<farStart+length-start;x+=190){
      far.fillRect(x,74+(x%4)*13,3,38)
      far.fillRect(x+8,98+(x%3)*15,2,25)
    }
    const ruins=this.add.graphics().setScrollFactor(midFactor,.2).setDepth(-7)
    for(let x=midStart+35;x<midStart+length-start;x+=430){
      ruins.fillStyle(0x0b2b3d,.95).fillRect(x,225,34,235).fillRect(x+78,185,28,275)
      ruins.fillStyle(0x1d4d5b,1).fillRect(x-12,217,135,18).fillRect(x+7,260,76,10)
      ruins.fillStyle(0x28767b,.8).fillRect(x+8,227,4,213).fillRect(x+87,192,4,246)
      ruins.fillStyle(0x4fd2c4,.75).fillRect(x+21,284,12,3).fillRect(x+80,310,14,3)
      ruins.fillStyle(0x0e3547,.95).fillEllipse(x+60,190,130,56)
    }
    const foreground=this.add.graphics().setScrollFactor(frontFactor,.45).setDepth(-6)
    for(let x=frontStart;x<frontStart+length-start;x+=270){
      foreground.fillStyle(0x082536,.92).fillTriangle(x,520,x+32,400,x+61,520)
      foreground.fillTriangle(x+47,520,x+91,365,x+128,520)
      foreground.fillStyle(0x1b6870,.86).fillRect(x+7,496,8,24).fillRect(x+78,478,9,42)
      foreground.fillStyle(0x83e8d1,.72).fillRect(x+25,430,3,8).fillRect(x+100,405,3,9)
    }
    const bubbles=this.add.graphics().setScrollFactor(frontFactor,.32).setDepth(-5)
    bubbles.lineStyle(2,0x80e1e5,.45)
    for(let x=frontStart+40;x<frontStart+length-start;x+=125){
      bubbles.strokeCircle(x,96+(x%5)*28,3+(x%4))
      bubbles.strokeCircle(x+28,250+(x%3)*31,2+(x%3))
    }
  }
  drawPythonPeaksPits(){
    // Decorative only: these shapes stay open and add no Arcade bodies.
    const art=this.add.graphics().setDepth(-1)
    const groundTop=448
    const pitBottom=570
    for(const [left,right] of this.level.gaps){
      const width=right-left
      art.fillStyle(0x102033).fillRect(left,groundTop,width,pitBottom-groundTop)
      art.fillStyle(0x18344a).fillRect(left+5,groundTop+8,Math.max(0,width-10),pitBottom-groundTop-8)
      art.fillStyle(0x0c1d31,.92).fillRect(left+12,groundTop+22,Math.max(0,width-24),pitBottom-groundTop-22)
      // Snow caps and exposed blue stone mark each open edge.
      art.fillStyle(0xe7f5ff).fillRect(left-2,groundTop-3,12,4)
      art.fillStyle(0xb7d7e8).fillRect(left,groundTop+1,7,32)
      art.fillStyle(0x698da8).fillRect(left+7,groundTop+5,6,34)
      art.fillStyle(0xe7f5ff).fillRect(right-10,groundTop-3,12,4)
      art.fillStyle(0xb7d7e8).fillRect(right-7,groundTop+1,7,32)
      art.fillStyle(0x698da8).fillRect(right-13,groundTop+5,6,34)
      // Icicles hang into the opening without bridging it.
      art.fillStyle(0xc9ecf7)
      art.fillTriangle(left+15,groundTop+1,left+20,groundTop+1,left+18,groundTop+13)
      art.fillTriangle(left+25,groundTop+1,left+31,groundTop+1,left+28,groundTop+10)
      art.fillTriangle(right-31,groundTop+1,right-25,groundTop+1,right-28,groundTop+12)
      art.fillTriangle(right-20,groundTop+1,right-15,groundTop+1,right-18,groundTop+9)
      // Faceted ice and rock sit below the lip as background detail only.
      art.fillStyle(0x83b8cf).fillTriangle(left+8,groundTop+34,left+22,groundTop+31,left+18,groundTop+43)
      art.fillStyle(0x54738c).fillRect(left+10,groundTop+48,8,4)
      art.fillStyle(0x83b8cf).fillTriangle(right-9,groundTop+37,right-23,groundTop+32,right-17,groundTop+45)
      art.fillStyle(0x54738c).fillRect(right-19,groundTop+51,9,4)
      art.fillStyle(0x7397ae).fillRect(left+width*.42,groundTop+pitBottom-groundTop-15,12,4)
      art.fillStyle(0x45647e).fillRect(left+width*.62,groundTop+pitBottom-groundTop-9,9,3)
    }
  }
  createPythonPeaksHazardTextures(){
    if(!this.textures.exists('python-peaks-ice-spikes')){
      const g=this.make.graphics({x:0,y:0,add:false})
      g.fillStyle(0x29465f)
      g.fillTriangle(0,24,11,24,8,8)
      g.fillTriangle(7,24,21,24,17,1)
      g.fillTriangle(17,24,30,24,26,7)
      g.fillTriangle(26,24,38,24,34,11)
      g.fillStyle(0x91d8ea)
      g.fillTriangle(3,21,8,21,8,12)
      g.fillTriangle(10,21,16,21,17,5)
      g.fillTriangle(20,21,25,21,26,11)
      g.fillTriangle(29,21,33,21,34,14)
      g.fillStyle(0xdff8ff).fillRect(16,5,2,7).fillRect(7,13,2,4).fillRect(25,12,2,4)
      g.fillStyle(0x527f9b).fillRect(1,22,36,2)
      g.generateTexture('python-peaks-ice-spikes',38,24)
      g.destroy()
    }
    if(!this.textures.exists('python-peaks-falling-icicle')){
      const g=this.make.graphics({x:0,y:0,add:false})
      g.fillStyle(0x29465f).fillTriangle(0,0,20,0,10,36)
      g.fillStyle(0x7dbbd3).fillTriangle(3,2,17,2,10,31)
      g.fillStyle(0xdff8ff).fillTriangle(5,3,11,3,9,24)
      g.fillStyle(0xa8e4f1).fillRect(12,5,3,7).fillRect(11,15,2,5)
      g.generateTexture('python-peaks-falling-icicle',20,36)
      g.destroy()
    }
  }
  createPythonPeaksHazards(){
    if(this.level.id!=='peaks')return
    this.createPythonPeaksHazardTextures()
    this.pythonPeaksSpikeBodies=this.physics.add.staticGroup()
    this.pythonPeaksSpikeXs=[180,2520,2955]
    for(const x of this.pythonPeaksSpikeXs){
      this.add.image(x,448,'python-peaks-ice-spikes').setOrigin(.5,1).setDepth(5)
      const body=this.add.rectangle(x,440,32,16,0x000000,0).setVisible(false)
      this.physics.add.existing(body,true)
      body.setData('damageLocked',false)
      this.pythonPeaksSpikeBodies.add(body)
    }

    // Each icicle hangs over an existing ledge and uses its own small Arcade body.
    this.pythonPeaksIcicles=this.physics.add.group({allowGravity:false})
    const iciclePlacements=[
      {x:600,homeY:205,landingY:298},
      {x:2100,homeY:255,landingY:358},
      {x:3030,homeY:175,landingY:278},
    ]
    for(const [index,point] of iciclePlacements.entries()){
      const icicle=this.physics.add.sprite(point.x,point.homeY,'python-peaks-falling-icicle')
        .setOrigin(.5,0).setDepth(7).setVisible(true)
      icicle.body.setAllowGravity(false).setImmovable(false).setSize(12,24).setOffset(4,3)
      icicle.body.enable=false
      this.pythonPeaksIcicles.add(icicle)
      const warning=this.add.text(point.x,point.landingY-22,'!',{
        fontFamily:'monospace',fontSize:'22px',fontStyle:'bold',color:'#ffe16b',
        backgroundColor:'#29384b',padding:{x:5,y:1},
      }).setOrigin(.5).setDepth(8).setVisible(false)
      icicle.setData('index',index)
      icicle.setData('homeX',point.x)
      icicle.setData('homeY',point.homeY)
      icicle.setData('landingY',point.landingY)
      icicle.setData('state','idle')
      icicle.setData('warningAt',0)
      icicle.setData('rearmAt',0)
      icicle.setData('didDamage',false)
      icicle.setData('requiresClear',false)
      icicle.setData('warning',warning)
    }
    this.physics.add.collider(this.pythonPeaksIcicles,this.platforms,icicle=>this.rearmPythonPeaksIcicle(icicle))
  }
  createMosslightHazardTextures(){
    if(!this.textures.exists('mosslight-falling-stalactite')){
      const g=this.make.graphics({x:0,y:0,add:false})
      g.fillStyle(0x172b28).fillTriangle(0,0,28,0,14,46)
      g.fillStyle(0x455b4d).fillTriangle(3,2,24,2,14,39)
      g.fillStyle(0x78916b).fillTriangle(5,3,13,4,12,28)
      g.fillStyle(0xa7c17c).fillRect(8,8,3,8).fillRect(15,19,3,5)
      g.fillStyle(0x263a32).fillRect(4,1,6,3).fillRect(20,1,5,3)
      g.generateTexture('mosslight-falling-stalactite',28,46)
      g.destroy()
    }
    if(!this.textures.exists('mosslight-falling-rock')){
      const g=this.make.graphics({x:0,y:0,add:false})
      g.fillStyle(0x172622).fillTriangle(3,8,18,0,31,7).fillTriangle(0,12,10,3,29,10).fillTriangle(2,17,20,7,30,18)
      g.fillStyle(0x536457).fillTriangle(4,9,18,2,26,8).fillTriangle(3,13,12,6,27,12).fillTriangle(5,16,20,9,26,17)
      g.fillStyle(0xa0ad78).fillRect(9,7,5,2).fillRect(19,11,4,2)
      g.fillStyle(0x293a30).fillRect(4,17,22,3)
      g.generateTexture('mosslight-falling-rock',32,22)
      g.destroy()
    }
    if(!this.textures.exists('mosslight-poison-mushroom')){
      const g=this.make.graphics({x:0,y:0,add:false})
      g.fillStyle(0x26342d).fillRect(13,16,9,14)
      g.fillStyle(0xb9c98b).fillRect(15,18,3,9)
      g.fillStyle(0x28372e).fillEllipse(17,15,34,19)
      g.fillStyle(0x668749).fillEllipse(17,13,31,16)
      g.fillStyle(0x9bd66d).fillRect(7,12,7,3).fillRect(17,7,6,3).fillRect(25,13,5,3)
      g.fillStyle(0xd2f49b).fillRect(9,11,3,2).fillRect(19,6,3,2)
      g.fillStyle(0x536d49).fillRect(4,28,9,2).fillRect(22,28,10,2)
      g.generateTexture('mosslight-poison-mushroom',34,31)
      g.destroy()
    }
  }
  createMosslightHazards(){
    if(this.level.id!=='mosslight')return
    this.createMosslightHazardTextures()
    this.mosslightFallingHazards=this.physics.add.group({allowGravity:false})
    const fallingPlacements=[
      {kind:'stalactite',x:420,homeY:170,landingY:378,warningMs:850,triggerRadius:105,bodyWidth:12,bodyHeight:24,texture:'mosslight-falling-stalactite'},
      {kind:'rock',x:1155,homeY:220,landingY:448,warningMs:900,triggerRadius:90,bodyWidth:20,bodyHeight:22,texture:'mosslight-falling-rock'},
      {kind:'stalactite',x:1600,homeY:170,landingY:358,warningMs:850,triggerRadius:105,bodyWidth:12,bodyHeight:24,texture:'mosslight-falling-stalactite'},
    ]
    for(const [index,point] of fallingPlacements.entries()){
      // This invisible Arcade object owns the small damage body. Artwork and
      // warning indicators are separate display objects with no collision.
      const sensor=this.add.rectangle(point.x,point.homeY,point.bodyWidth,point.bodyHeight,0x000000,0).setVisible(false)
      this.physics.add.existing(sensor)
      sensor.body.setAllowGravity(false).setImmovable(false).setSize(point.bodyWidth,point.bodyHeight)
      sensor.body.enable=false
      this.mosslightFallingHazards.add(sensor)
      const art=this.add.image(point.x,point.homeY,point.texture).setDepth(8).setVisible(true)
      const warning=this.add.graphics().setDepth(9).setVisible(false)
      if(point.kind==='stalactite'){
        warning.fillStyle(0x30251f,.86).fillRect(point.x-11,point.landingY-27,22,22)
        warning.lineStyle(2,0xffd46b,1).strokeRect(point.x-11,point.landingY-27,22,22)
        warning.fillStyle(0xffe27a).fillRect(point.x-2,point.landingY-23,4,11).fillRect(point.x-2,point.landingY-9,4,3)
      }else{
        warning.fillStyle(0x2a3027,.8).fillEllipse(point.x,point.landingY-5,42,11)
        warning.lineStyle(2,0xc7b36e,.95).lineBetween(point.x-12,point.landingY-23,point.x-4,point.landingY-31)
        warning.lineBetween(point.x-4,point.landingY-31,point.x+1,point.landingY-25)
        warning.lineBetween(point.x+1,point.landingY-25,point.x+9,point.landingY-34)
        warning.fillStyle(0xffcf67).fillRect(point.x-2,point.landingY-21,4,10).fillRect(point.x-2,point.landingY-8,4,3)
      }
      warning.setVisible(false)
      sensor.setData('index',index).setData('kind',point.kind).setData('homeX',point.x).setData('homeY',point.homeY)
        .setData('landingY',point.landingY).setData('warningMs',point.warningMs).setData('triggerRadius',point.triggerRadius)
        .setData('bodyHeight',point.bodyHeight).setData('state','idle').setData('warningAt',0).setData('rearmAt',0)
        .setData('didDamage',false).setData('requiresClear',false).setData('art',art).setData('warning',warning)
    }
    this.physics.add.collider(this.mosslightFallingHazards,this.platforms,hazard=>this.impactMosslightFallingHazard(hazard))

    const sporeX=960, platformTop=368
    this.mosslightSporeMushroom=this.add.image(sporeX,platformTop,'mosslight-poison-mushroom').setOrigin(.5,1).setDepth(8)
    this.mosslightSporeCloud=this.add.graphics().setDepth(9).setVisible(false)
    this.mosslightSporeCloud.fillStyle(0x94d95e,.25).fillEllipse(sporeX,platformTop-29,72,30)
    this.mosslightSporeCloud.fillStyle(0xb9f078,.65)
      .fillCircle(sporeX-21,platformTop-28,4).fillCircle(sporeX-8,platformTop-39,3)
      .fillCircle(sporeX+8,platformTop-33,5).fillCircle(sporeX+23,platformTop-42,3)
    this.mosslightSporeCloud.lineStyle(2,0xcaf587,.8).strokeEllipse(sporeX,platformTop-29,72,30)
    this.mosslightSporeWarning=this.add.text(sporeX,platformTop-58,'SPORES!',{
      fontFamily:'monospace',fontSize:'10px',fontStyle:'bold',color:'#d8ff9a',backgroundColor:'#28362b',padding:{x:4,y:2},
    }).setOrigin(.5).setDepth(10).setVisible(false)
    this.mosslightSporeBody=this.add.rectangle(sporeX,platformTop-13,56,24,0x000000,0).setVisible(false)
    this.physics.add.existing(this.mosslightSporeBody,true)
    this.mosslightSporeBody.body.enable=false
    this.mosslightSporeBody.setData('state','idle').setData('warningAt',0).setData('activeUntil',0).setData('rearmAt',0)
      .setData('didDamage',false).setData('requiresClear',false).setData('x',sporeX).setData('triggerRadius',100)
  }
  updateMosslightHazards(now=this.time.now){
    if(this.level.id!=='mosslight'||!this.player?.active)return
    const playerX=this.player.x
    for(const hazard of this.mosslightFallingHazards?.getChildren()||[]){
      if(!hazard.active)continue
      const state=hazard.getData('state'),x=hazard.getData('homeX'),distance=Math.abs(playerX-x)
      const art=hazard.getData('art'),warning=hazard.getData('warning')
      if(state==='idle'){
        if(hazard.getData('requiresClear')){
          if(distance>hazard.getData('triggerRadius')+45)hazard.setData('requiresClear',false)
          else continue
        }
        if(distance<=hazard.getData('triggerRadius')&&this.player.y>hazard.getData('homeY')+35){
          hazard.setData('state','warning').setData('warningAt',now+hazard.getData('warningMs'))
          warning.setVisible(true).setAlpha(1)
        }
      }else if(state==='warning'){
        warning.setAlpha(.55+Math.abs(Math.sin(now/65))*.45)
        if(now>=hazard.getData('warningAt'))this.dropMosslightFallingHazard(hazard)
      }else if(state==='falling'){
        art.setPosition(hazard.x,hazard.y)
        if(hazard.y>570)this.rearmMosslightFallingHazard(hazard)
      }else if(state==='rearming'&&now>=hazard.getData('rearmAt')){
        const stillNear=distance<=hazard.getData('triggerRadius')+45
        hazard.body.reset(x,hazard.getData('homeY'))
        hazard.body.setVelocity(0,0).setAllowGravity(false)
        hazard.body.enable=false
        art.setPosition(x,hazard.getData('homeY')).setVisible(true)
        hazard.setData('state','idle').setData('didDamage',false).setData('requiresClear',stillNear)
      }
    }
    const spore=this.mosslightSporeBody
    if(spore?.active){
      const state=spore.getData('state'),distance=Math.abs(playerX-spore.getData('x'))
      if(state==='idle'){
        if(spore.getData('requiresClear')){
          if(distance>spore.getData('triggerRadius')+45)spore.setData('requiresClear',false)
        }else if(distance<=spore.getData('triggerRadius')&&this.player.y>285){
          spore.setData('state','warning').setData('warningAt',now+850).setData('didDamage',false)
          this.mosslightSporeWarning.setVisible(true).setAlpha(1)
          this.mosslightSporeCloud.setVisible(true).setAlpha(.28)
        }
      }else if(state==='warning'){
        const pulse=.28+Math.abs(Math.sin(now/80))*.42
        this.mosslightSporeCloud.setAlpha(pulse)
        this.mosslightSporeWarning.setAlpha(.55+Math.abs(Math.sin(now/65))*.45)
        if(now>=spore.getData('warningAt')){
          spore.setData('state','active').setData('activeUntil',now+1300)
          spore.body.enable=true
          this.mosslightSporeCloud.setAlpha(.72)
        }
      }else if(state==='active'){
        this.mosslightSporeCloud.setAlpha(.55+Math.abs(Math.sin(now/105))*.28)
        if(now>=spore.getData('activeUntil'))this.rearmMosslightSpores()
      }else if(state==='rearming'&&now>=spore.getData('rearmAt')){
        const stillNear=distance<=spore.getData('triggerRadius')+45
        spore.setData('state','idle').setData('didDamage',false).setData('requiresClear',stillNear)
      }
    }
  }
  dropMosslightFallingHazard(hazard){
    if(!hazard?.active||hazard.getData('state')!=='warning')return
    hazard.setData('state','falling').setData('didDamage',false)
    hazard.getData('warning')?.setVisible(false)
    hazard.body.reset(hazard.getData('homeX'),hazard.getData('homeY'))
    hazard.body.enable=true
    hazard.body.setAllowGravity(true).setVelocityY(55)
    hazard.getData('art')?.setPosition(hazard.x,hazard.y)
  }
  impactMosslightFallingHazard(hazard){
    if(!hazard?.active||hazard.getData('state')!=='falling')return
    this.rearmMosslightFallingHazard(hazard)
  }
  hitMosslightFallingHazard(hazard){
    if(this.level.id!=='mosslight'||!hazard?.active||hazard.getData('state')!=='falling'||hazard.getData('didDamage'))return
    hazard.setData('didDamage',true)
    this.applyMosslightHazardDamage()
    this.rearmMosslightFallingHazard(hazard)
  }
  rearmMosslightFallingHazard(hazard){
    if(!hazard?.active||hazard.getData('state')!=='falling')return
    hazard.setData('state','rearming').setData('rearmAt',this.time.now+1200)
    hazard.getData('warning')?.setVisible(false)
    hazard.body.setVelocity(0,0).setAllowGravity(false)
    hazard.body.enable=false
    hazard.getData('art')?.setVisible(false)
  }
  hitMosslightSpores(){
    const spore=this.mosslightSporeBody
    if(this.level.id!=='mosslight'||!spore?.active||spore.getData('state')!=='active'||spore.getData('didDamage'))return
    spore.setData('didDamage',true)
    spore.body.enable=false
    this.applyMosslightHazardDamage()
    this.rearmMosslightSpores()
  }
  rearmMosslightSpores(){
    const spore=this.mosslightSporeBody
    if(!spore?.active||spore.getData('state')==='rearming')return
    spore.setData('state','rearming').setData('rearmAt',this.time.now+1300)
    spore.body.enable=false
    this.mosslightSporeCloud?.setVisible(false)
    this.mosslightSporeWarning?.setVisible(false)
  }
  applyMosslightHazardDamage(){
    if(this.level.id!=='mosslight'||this.gameOver||this.heroDeathPending)return
    this.lives=Math.max(0,this.lives-1)
    this.updateLivesHud()
    if(this.lives===0){
      this.heroDeathPending=true
      this.heroSpecialQueue=[]
      this.physics.world.pause()
      this.playHeroSpecialAnimation('hero-hurt',()=>this.playHeroSpecialAnimation('hero-death',()=>this.showGameOver()))
    }else{
      this.playHeroSpecialAnimation('hero-hurt')
      this.hurtPlayer()
    }
  }
  pauseMosslightHazardTimers(delta){
    if(this.level?.id!=='mosslight'||!delta)return
    for(const hazard of this.mosslightFallingHazards?.getChildren()||[]){
      if(hazard.getData('state')==='warning')hazard.setData('warningAt',hazard.getData('warningAt')+delta)
      else if(hazard.getData('state')==='rearming')hazard.setData('rearmAt',hazard.getData('rearmAt')+delta)
    }
    const spore=this.mosslightSporeBody
    if(spore?.getData('state')==='warning')spore.setData('warningAt',spore.getData('warningAt')+delta)
    else if(spore?.getData('state')==='active')spore.setData('activeUntil',spore.getData('activeUntil')+delta)
    else if(spore?.getData('state')==='rearming')spore.setData('rearmAt',spore.getData('rearmAt')+delta)
  }
  updatePythonPeaksHazards(now=this.time.now){
    if(this.level.id!=='peaks'||!this.player?.active)return
    const playerX=this.player.x
    for(const icicle of this.pythonPeaksIcicles.getChildren()){
      if(!icicle.active)continue
      const state=icicle.getData('state')
      const warning=icicle.getData('warning')
      const distance=Math.abs(playerX-icicle.getData('homeX'))
      if(state==='idle'){
        if(icicle.getData('requiresClear')){
          if(distance>150)icicle.setData('requiresClear',false)
          else continue
        }
        if(distance<=105&&this.player.y>icicle.getData('homeY')+20){
          icicle.setData('state','warning')
          icicle.setData('warningAt',now+850)
          warning.setVisible(true).setAlpha(1)
        }
      }else if(state==='warning'){
        warning.setAlpha(.55+Math.abs(Math.sin(now/90))*.45)
        if(now>=icicle.getData('warningAt'))this.dropPythonPeaksIcicle(icicle)
      }else if(state==='falling'){
        if(icicle.y>560)this.rearmPythonPeaksIcicle(icicle)
      }else if(state==='rearming'&&now>=icicle.getData('rearmAt')){
        const stillNear=Math.abs(playerX-icicle.getData('homeX'))<=150
        icicle.body.reset(icicle.getData('homeX'),icicle.getData('homeY'))
        icicle.body.setVelocity(0,0).setAllowGravity(false)
        icicle.body.enable=false
        icicle.setPosition(icicle.getData('homeX'),icicle.getData('homeY')).setVisible(true)
        icicle.setData('state','idle').setData('didDamage',false).setData('requiresClear',stillNear)
      }
    }
  }
  dropPythonPeaksIcicle(icicle){
    if(!icicle?.active||icicle.getData('state')!=='warning')return
    icicle.setData('state','falling').setData('didDamage',false)
    icicle.getData('warning')?.setVisible(false)
    icicle.body.reset(icicle.getData('homeX'),icicle.getData('homeY'))
    icicle.body.enable=true
    icicle.body.setAllowGravity(true).setVelocityY(55)
  }
  rearmPythonPeaksIcicle(icicle){
    if(!icicle?.active||icicle.getData('state')!=='falling')return
    icicle.setData('state','rearming').setData('rearmAt',this.time.now+1000)
    icicle.getData('warning')?.setVisible(false)
    icicle.body.setVelocity(0,0).setAllowGravity(false)
    icicle.body.enable=false
    icicle.setVisible(false)
  }
  hitPythonPeaksIcicle(icicle){
    if(!icicle?.active||icicle.getData('state')!=='falling'||icicle.getData('didDamage'))return
    icicle.setData('didDamage',true)
    this.applyPythonPeaksHazardDamage()
    this.rearmPythonPeaksIcicle(icicle)
  }
  hitPythonPeaksSpike(spikeBody){
    if(this.level.id!=='peaks'||!spikeBody?.active||spikeBody.getData('damageLocked')||this.gameOver||this.heroDeathPending)return
    spikeBody.setData('damageLocked',true)
    this.applyPythonPeaksHazardDamage()
    this.time.delayedCall(650,()=>{if(spikeBody.active)spikeBody.setData('damageLocked',false)})
  }
  applyPythonPeaksHazardDamage(){
    if(this.level.id!=='peaks'||this.gameOver||this.heroDeathPending)return
    this.lives=Math.max(0,this.lives-1)
    this.updateLivesHud()
    if(this.lives===0){
      this.heroDeathPending=true
      this.heroSpecialQueue=[]
      this.physics.world.pause()
      this.playHeroSpecialAnimation('hero-hurt',()=>this.playHeroSpecialAnimation('hero-death',()=>this.showGameOver()))
    }else{
      this.playHeroSpecialAnimation('hero-hurt')
      this.hurtPlayer()
    }
  }
  updatePythonPeaksSurfaceTraction(){
    const body=this.player?.body
    if(this.level.id!=='peaks'||!body)return
    const onSlipperyIce=body.blocked.down&&this.platforms.getChildren().some(platform=>{
      const surface=platform.body
      return platform.getData('slipperyIce')&&surface&&body.right>surface.left+1&&body.left<surface.right-1&&Math.abs(body.bottom-surface.top)<=8
    })
    body.setDragX(onSlipperyIce?250:1250)
  }
  pausePythonPeaksIcicleTimers(delta){
    if(this.level.id!=='peaks'||!this.pythonPeaksIcicles)return
    for(const icicle of this.pythonPeaksIcicles.getChildren()){
      const state=icicle.getData('state')
      if(state==='warning')icicle.setData('warningAt',icicle.getData('warningAt')+delta)
      else if(state==='rearming')icicle.setData('rearmAt',icicle.getData('rearmAt')+delta)
    }
  }
  drawBytewoodPits(){
    // Decorative depth only: these shapes have no bodies and do not bridge gaps.
    const g=this.add.graphics().setDepth(-1)
    const groundTop=448
    const pitBottom=570
    for(const [left,right] of this.level.gaps){
      const width=right-left
      g.fillStyle(0x172a32).fillRect(left,groundTop,width,pitBottom-groundTop)
      g.fillStyle(0x213a3a).fillRect(left+5,groundTop+8,Math.max(0,width-10),pitBottom-groundTop-8)
      g.fillStyle(0x111f2a,.92).fillRect(left+12,groundTop+19,Math.max(0,width-24),pitBottom-groundTop-19)

      // Layered soil walls sit just below each grass lip.
      g.fillStyle(0x9a6740).fillRect(left,groundTop,7,30)
      g.fillStyle(0x624332).fillRect(left+7,groundTop+3,6,35)
      g.fillStyle(0x9a6740).fillRect(right-7,groundTop,7,30)
      g.fillStyle(0x624332).fillRect(right-13,groundTop+3,6,35)
      g.fillStyle(0xc18a54).fillRect(left,groundTop,7,3)
      g.fillStyle(0xc18a54).fillRect(right-7,groundTop,7,3)

      // Roots hang from the edges, with small stones at the shaded bottom.
      g.fillStyle(0x49382d).fillRect(left+9,groundTop+31,3,12).fillRect(left+12,groundTop+40,5,3)
      g.fillStyle(0x49382d).fillRect(right-12,groundTop+27,3,15).fillRect(right-16,groundTop+39,5,3)
      g.fillStyle(0x8c684d).fillRect(left+18,pitBottom-12,9,4).fillRect(right-31,pitBottom-17,12,5)
      g.fillStyle(0x52604f).fillRect(left+30,pitBottom-8,6,3).fillRect(right-17,pitBottom-7,5,3)

      // Jagged shadow bands soften the hard opening against the forest sky.
      g.fillStyle(0x172a32).fillRect(left-3,groundTop-2,5,4).fillRect(right-2,groundTop-2,5,4)
      g.fillStyle(0x315247).fillRect(left+13,groundTop+3,8,2).fillRect(right-22,groundTop+3,9,2)
    }
  }
  createVillageThorns(){
    this.thornDamageLocked=false
    this.thornBodies=this.physics.add.staticGroup()
    for(const x of [160,1270,1880]){
      const left=x-18,groundY=448
      const art=this.add.graphics().setDepth(0)
      // Chunky dark outline and leafy base, drawn in native pixel units.
      art.fillStyle(0x14251d).fillRect(left,groundY-11,36,11)
      art.fillStyle(0x24452a).fillRect(left+2,groundY-10,32,9)
      art.fillStyle(0x37663a).fillRect(left+5,groundY-8,26,6)
      art.fillStyle(0x75a94c).fillRect(left+7,groundY-8,5,2)
      art.fillStyle(0x609345).fillRect(left+19,groundY-7,6,2)
      // Three stepped, high-contrast thorn tips.
      for(const spikeX of [left+4,left+14,left+24]){
        art.fillStyle(0x14251d).fillRect(spikeX,groundY-11,8,2)
        art.fillRect(spikeX+2,groundY-14,4,3)
        art.fillRect(spikeX+3,groundY-18,2,4)
        art.fillStyle(0x8daa55).fillRect(spikeX+3,groundY-13,2,3)
      }
      // Short side thorns make the hazard silhouette readable at game scale.
      art.fillStyle(0x14251d).fillRect(left,groundY-7,5,3).fillRect(left+31,groundY-8,5,3)
      art.fillStyle(0x5e8942).fillRect(left+1,groundY-6,3,1).fillRect(left+32,groundY-7,3,1)

      const hitbox=this.add.rectangle(x,groundY-8,36,16,0x000000,0).setVisible(false)
      this.physics.add.existing(hitbox,true)
      this.thornBodies.add(hitbox)
      hitbox.setData('thornX',x)
      hitbox.setData('thornArt',art)
      hitbox.once('destroy',()=>art.destroy())
    }
  }
  hitThornPatch(){
    if(this.thornDamageLocked||this.gameOver||this.heroDeathPending)return
    this.thornDamageLocked=true
    this.lives=Math.max(0,this.lives-1)
    this.updateLivesHud()
    if(this.lives===0){
      this.heroDeathPending=true
      this.heroSpecialQueue=[]
      this.physics.world.pause()
      this.playHeroSpecialAnimation('hero-hurt',()=>this.playHeroSpecialAnimation('hero-death',()=>this.showGameOver()))
    }else{
      this.playHeroSpecialAnimation('hero-hurt')
      this.hurtPlayer()
    }
    // Respawning moves the player away from the patch; release the guard so
    // a later, separate contact can still cost a life.
    this.time.delayedCall(450,()=>{this.thornDamageLocked=false})
  }
  createVillagePlatformTextures(){
    const palette={
      earth:{top:0x61b84d,light:0x9bd866,shade:0x337642,dirt:0x805033,soil:0x633d2e,rock:0xb28255},
      stone:{top:0x6ba34e,light:0xa2d66a,shade:0x3b7046,dirt:0x777b70,soil:0x515750,rock:0xa5a697},
      wood:{top:0x72bd55,light:0xa7df70,shade:0x3a7646,dirt:0x9a6238,soil:0x70452e,rock:0xc08a4c},
    }
    for(const [style,c] of Object.entries(palette)) for(const height of [24,72]){
      const key=`bytewood-platform-${style}-${height}`
      if(this.textures.exists(key)) continue
      const g=this.make.graphics({x:0,y:0,add:false})
      g.fillStyle(c.dirt).fillRect(0,0,48,height)
      g.fillStyle(c.soil).fillRect(0,height-7,48,7)
      g.fillStyle(c.shade).fillRect(0,5,48,2)
      g.fillStyle(c.top).fillRect(0,0,48,5)
      g.fillStyle(c.light).fillRect(0,0,48,2).fillRect(4,3,9,2).fillRect(31,2,8,2)
      // Pixel-sized stones and soil seams add depth below the collision edge.
      for(let y=10;y<height-4;y+=13){
        g.fillStyle(c.soil).fillRect((y*7)%37+3,y,5,2)
        g.fillStyle(c.rock).fillRect((y*11)%39+4,y+4,4,3)
      }
      g.fillStyle(c.rock).fillRect(6,8,4,3).fillRect(28,height-12,5,3).fillRect(40,9,3,2)
      g.generateTexture(key,48,height)
      g.destroy()
    }
  }
  createPythonPeaksPlatformTextures(){
    const palette={
      'snowy-rock':{base:0x657e98,shade:0x40566f,light:0x91a9bb,snow:0xe8f6ff,snowShade:0xbddbe9,accent:0x7ac8d8},
      'icy-stone':{base:0x6392aa,shade:0x3d607b,light:0x9dc9d8,snow:0xf0fbff,snowShade:0xc5e8f0,accent:0x8be1ed},
      wood:{base:0x805c48,shade:0x523d38,light:0xb0815d,snow:0xe7f4fb,snowShade:0xb7d2df,accent:0xd2a86e},
    }
    for(const [style,c] of Object.entries(palette)) for(const height of [24,72]){
      const key=`python-peaks-platform-${style}-${height}`
      if(this.textures.exists(key))continue
      const g=this.make.graphics({x:0,y:0,add:false})
      g.fillStyle(c.base).fillRect(0,0,48,height)
      g.fillStyle(c.shade).fillRect(0,height-5,48,5)
      if(style==='wood'){
        for(let x=0;x<48;x+=12){
          g.fillStyle(c.shade).fillRect(x,6,2,height-12)
          g.fillStyle(c.light).fillRect(x+4,10,5,2)
          g.fillStyle(c.accent).fillRect(x+2,height-10,2,2)
        }
      }else{
        for(let y=11;y<height-5;y+=13){
          g.fillStyle(c.shade).fillRect((y*7)%39+3,y,6,2)
          g.fillStyle(c.light).fillRect((y*11)%37+5,y+4,5,3)
          g.fillStyle(c.accent).fillRect((y*5)%41+2,y+8,3,2)
        }
      }
      // The snow shelf aligns with, and never extends beyond, the static body.
      g.fillStyle(c.snowShade).fillRect(0,3,48,3)
      g.fillStyle(c.snow).fillRect(0,0,48,3)
      g.fillStyle(c.snow).fillRect(3,3,9,2).fillRect(28,3,12,2)
      g.fillStyle(c.snowShade).fillRect(12,4,5,2).fillRect(40,4,5,2)
      if(height>=72){
        g.fillStyle(c.accent).fillRect(7,27,3,8).fillRect(36,48,4,7)
        g.fillStyle(c.light).fillRect(10,28,2,5).fillRect(33,50,3,4)
      }
      g.generateTexture(key,48,height)
      g.destroy()
    }
  }
  addPlatform(x,y,w,h,color,style='earth'){
    const r=this.add.rectangle(x,y,w,h,color).setStrokeStyle(2,0x334536)
    this.physics.add.existing(r,true)
    this.platforms.add(r)
    if(this.level.id==='village'){
      const art=this.add.tileSprite(x-w/2,y-h/2,w,h,`bytewood-platform-${style}-${h}`).setOrigin(0,0).setDepth(0)
      let details=null
      if(h>=72&&w>120){
        details=this.add.graphics().setDepth(0)
        for(let px=Math.ceil((x-w/2+55)/160)*160;px<x+w/2-24;px+=160){
          const surface=y-h/2
          if((Math.floor(px/160)%3)===1){
            details.fillStyle(0x397a43).fillRect(px,surface-4,2,5)
            details.fillStyle(0xffdf68).fillRect(px-2,surface-7,3,3)
            details.fillStyle(0xf18b8b).fillRect(px+2,surface-6,3,3)
          }else{
            details.fillStyle(0xf0d8a0).fillRect(px,surface-3,4,3)
            details.fillStyle(0xc45f48).fillRect(px-1,surface-6,6,3)
            details.fillStyle(0xf1a26e).fillRect(px,surface-6,4,2)
          }
        }
      }
      // Keep the original static body as the sole collision surface.
      r.setVisible(false)
      r.once('destroy',()=>{art.destroy();details?.destroy()})
    } else if(this.level.id==='peaks'){
      const peaksStyle=style==='earth'?'snowy-rock':style
      const art=this.add.tileSprite(x-w/2,y-h/2,w,h,`python-peaks-platform-${peaksStyle}-${h}`).setOrigin(0,0).setDepth(0)
      r.setVisible(false)
      r.once('destroy',()=>art.destroy())
    } else if(this.level.id==='mosslight'){
      const art=this.add.graphics().setDepth(0)
      const left=x-w/2,top=y-h/2
      const palettes={
        'mossy-stone':{base:0x34473e,shade:0x202f2d,light:0x687b5a,moss:0x8bb86a,glow:0xa6dc83},
        'ancient-stone':{base:0x414b47,shade:0x252e30,light:0x778078,moss:0x698b5b,glow:0x91c778},
        wood:{base:0x51483b,shade:0x2c302c,light:0x89704d,moss:0x66844e,glow:0x9fc776},
        earth:{base:0x263b36,shade:0x192b2b,light:0x506653,moss:0x71885a,glow:0x9ac879},
      }
      const c=palettes[style]||palettes['mossy-stone']
      art.fillStyle(c.shade,1).fillRect(left,top,w,h)
      art.fillStyle(c.base,1).fillRect(left+2,top+2,w-4,h-4)
      art.fillStyle(c.moss,1).fillRect(left,top,w,4)
      art.fillStyle(c.glow,1).fillRect(left+4,top+1,Math.max(0,w-8),2)
      art.fillStyle(c.light,1).fillRect(left,top+6,w,2)
      if(style==='wood'){
        for(let px=left+15;px<left+w-5;px+=23){
          art.fillStyle(c.shade,1).fillRect(px,top+9,2,Math.max(2,h-14))
          art.fillStyle(c.light,1).fillRect(px+4,top+11,Math.min(10,w-(px-left)-6),2)
        }
        art.fillStyle(c.glow,1).fillRect(left+8,top+9,3,3).fillRect(left+w-12,top+9,3,3)
      }else{
        // Staggered masonry joints make each ledge read as a ruined roof or wall.
        for(let row=0;row<Math.ceil((h-9)/8);row++){
          const rowY=top+9+row*8
          if(rowY>=top+h-2)continue
          art.fillStyle(c.shade,1).fillRect(left+(row%2?14:5),rowY,2,Math.min(7,top+h-rowY))
          for(let px=left+(row%2?4:21);px<left+w-5;px+=34){
            art.fillStyle(c.light,1).fillRect(px,rowY+2,Math.min(9,left+w-px-3),2)
          }
        }
        // Small stepped cracks and hanging moss stay within the original artwork bounds.
        if(h===24){
          art.fillStyle(c.shade,1).fillRect(left+w*.28,top+9,3,3).fillRect(left+w*.28+3,top+12,3,3)
          art.fillStyle(c.moss,1).fillRect(left+w*.72,top+2,4,3).fillRect(left+w*.72+2,top+5,3,3)
        }
      }
      if(h>=60){
        art.fillStyle(c.moss,1).fillRect(left+16,top+2,3,5).fillRect(left+w-24,top+2,4,6)
        art.fillStyle(c.glow,.9).fillRect(left+20,top+3,3,3).fillRect(left+w-20,top+4,3,3)
      }
      r.setVisible(false)
      r.once('destroy',()=>art.destroy())
    } else if(this.level.id==='docks'&&style?.startsWith('docks-')){
      const art=this.add.graphics().setDepth(0)
      const left=x-w/2,top=y-h/2
      const metal=style==='docks-metal'
      const edge=metal?0x1c4559:0x1c3d4e
      const face=metal?0x346878:0x345b68
      const highlight=metal?0x72d7ca:0x5aa8a6
      art.fillStyle(0x092635,1).fillRect(left,top,w,h)
      art.fillStyle(face,1).fillRect(left+2,top+3,w-4,h-5)
      art.fillStyle(edge,1).fillRect(left,top,w,4).fillRect(left,top+h-4,w,4)
      art.fillStyle(highlight,1).fillRect(left+4,top+1,w-8,2)
      for(let px=left+12;px<left+w-8;px+=30){
        art.fillStyle(0x173a4b,1).fillRect(px,top+7,3,Math.max(2,h-14))
        art.fillStyle(0x7de4cf,.85).fillRect(px+6,top+8,4,2)
        art.fillStyle(0x102d3c,1).fillRect(px+1,top+h-10,5,3)
      }
      if(h>=60){
        art.fillStyle(0x52cfc4,.7).fillRect(left+18,top+16,w-36,3)
        art.fillStyle(0x0b2b3a,1).fillRect(left+26,top+28,w-52,6)
        art.fillStyle(0x49b9bb,.9).fillRect(left+30,top+30,w-60,2)
      }
      r.setVisible(false)
      r.once('destroy',()=>art.destroy())
    } else {
      this.add.rectangle(x,y-h/2+3,w-4,5,0xc1df72).setDepth(2)
    }
    return r
  }
  drawMosslightVillageStructures(){
    if(this.level.id!=='mosslight')return
    // Artwork only: these walls sit behind the walkable surfaces and add no bodies.
    const art=this.add.graphics().setDepth(-2)
    // Small abandoned house built beneath the first existing rooftop platform.
    const houseLeft=340,houseTop=400,houseWidth=120,houseBottom=448
    art.fillStyle(0x162625,1).fillRect(houseLeft-3,houseTop-2,houseWidth+6,houseBottom-houseTop+2)
    art.fillStyle(0x46534a,1).fillRect(houseLeft,houseTop,houseWidth,houseBottom-houseTop)
    art.fillStyle(0x596650,1).fillRect(houseLeft+4,houseTop+4,houseWidth-8,houseBottom-houseTop-8)
    // Uneven stone courses, chipped joints, and a broken lower corner.
    for(let row=0;row<4;row++){
      const rowY=houseTop+8+row*10
      art.fillStyle(0x303d39,1).fillRect(houseLeft+4,rowY,houseWidth-8,2)
      const offset=row%2?17:7
      for(let px=houseLeft+offset;px<houseLeft+houseWidth-8;px+=32){
        art.fillStyle(0x303d39,1).fillRect(px,rowY,2,10)
        art.fillStyle(0x788363,1).fillRect(px+5,rowY+3,10,2)
      }
    }
    art.fillStyle(0x172522,1).fillRect(houseLeft+46,houseTop+15,30,houseBottom-houseTop-15)
    art.fillStyle(0x785b43,1).fillRect(houseLeft+50,houseTop+19,22,houseBottom-houseTop-19)
    art.fillStyle(0x1c2827,1).fillRect(houseLeft+54,houseTop+27,14,21)
    // Two softly glowing windows; their tops remain below the solid rooftop art.
    for(const wx of [houseLeft+12,houseLeft+89]){
      art.fillStyle(0x1b2929,1).fillRect(wx,houseTop+7,19,17)
      art.fillStyle(0x86b990,1).fillRect(wx+3,houseTop+10,13,11)
      art.fillStyle(0xc3edaa,.8).fillRect(wx+5,houseTop+12,4,4)
      art.fillStyle(0x34463c,1).fillRect(wx+8,houseTop+10,2,11).fillRect(wx+3,houseTop+15,13,2)
    }
    art.fillStyle(0x26352e,1).fillRect(houseLeft+31,houseTop+27,4,12).fillRect(houseLeft+35,houseTop+39,5,3)
    art.fillStyle(0x718d5a,1).fillRect(houseLeft+5,houseTop+1,20,3).fillRect(houseLeft+94,houseTop+1,18,3)
    for(const vx of [houseLeft+8,houseLeft+108]){
      art.fillStyle(0x3d6848,1).fillRect(vx,houseTop+3,3,12).fillRect(vx+3,houseTop+12,3,9)
      art.fillStyle(0x8ebc69,1).fillRect(vx-2,houseTop+8,3,3).fillRect(vx+4,houseTop+17,3,3)
    }
    // Narrow ruin fragments occupy otherwise open ground; decorative only.
    art.fillStyle(0x202f2e,1).fillRect(1132,414,9,34).fillRect(1157,425,10,23)
    art.fillStyle(0x4a5a4d,1).fillRect(1134,416,5,30).fillRect(1159,427,6,19)
    art.fillStyle(0x718b5b,1).fillRect(1134,414,7,3).fillRect(1159,425,8,3)
    art.fillStyle(0x273533,1).fillRect(1138,430,3,2).fillRect(1159,437,4,2)
    // A broken stone arch in the quiet terminal section, beyond the exit trigger.
    art.fillStyle(0x1c2c2d,1).fillRect(2412,398,12,50).fillRect(2468,398,12,50).fillRect(2412,398,68,10)
    art.fillStyle(0x46574c,1).fillRect(2416,402,7,44).fillRect(2470,402,7,44).fillRect(2418,402,55,5)
    art.fillStyle(0x73885b,1).fillRect(2418,399,16,3).fillRect(2450,399,20,3)
    art.fillStyle(0x273633,1).fillRect(2434,421,4,3).fillRect(2455,434,5,2)
    // Glowing mushrooms and crystals mark edges without covering collectibles or routes.
    art.fillStyle(0x23413b,1).fillRect(1170,442,3,6).fillRect(1182,439,3,9)
    art.fillStyle(0xc579da,1).fillRect(1167,438,9,4).fillRect(1179,435,9,4)
    art.fillStyle(0xf0c7ff,1).fillRect(1170,438,3,2).fillRect(1182,435,3,2)
    art.fillStyle(0x388fa0,1).fillTriangle(2395,448,2402,432,2409,448)
    art.fillStyle(0x8ce4db,1).fillTriangle(2399,446,2402,436,2405,446)
    art.fillStyle(0x7b55ac,1).fillTriangle(2480,448,2486,435,2492,448)
    art.fillStyle(0xc9a0f0,1).fillTriangle(2483,446,2486,438,2489,446)
  }
  addTouchControls(){
    const make=(x,label,key)=>{const b=this.add.text(x,this.scale.height-64,label,{fontFamily:'monospace',fontSize:'20px',color:'#fff',backgroundColor:'#1b2b3a',padding:{x:15,y:12}}).setScrollFactor(0).setDepth(200).setInteractive();const down=ev=>{this.touch[key]=true;ev.event?.preventDefault?.()};const up=()=>this.touch[key]=false;b.on('pointerdown',down);b.on('pointerup',up);b.on('pointerout',up);return b}
    this.touchButtons=[make(16,'◀','left'),make(88,'▶','right'),make(this.scale.width-90,'JUMP','jump')]
    this.onTouchResize=()=>{this.touchButtons?.[2]?.setPosition(this.scale.width-90,this.scale.height-64)}
    this.scale.on('resize',this.onTouchResize)
    
this.events.once('shutdown',()=>{
  console.info('[CodeQuest trace] Challenge scene shutdown completed',{
    key:this.sys.settings.key,
    status:this.sys.settings.status,
  })

  this.scale.off('resize',this.onTouchResize)
  this.scale.off('resize',this.layoutCompletionUI,this)
  this.scale.off('resize',this.layoutGameOverUI,this)
  this.scale.off('resize',this.layoutChallengeUI,this)
  this.scale.off('resize',this.layoutOwlbarkUI,this)
  this.scale.off('resize',this.layoutOwlbarkRetreatButton,this)

  this.touch.left=false
  this.touch.right=false
  this.touch.jump=false

  this.input.keyboard?.removeCapture(['UP','DOWN','LEFT','RIGHT','SPACE'])
  this.tweens.killAll()
})

  }
  hitBlock(block){
    if(block.getData('used'))return
    block.setData('used',true);block.setFillStyle(0x8f7854)
    this.tweens.add({targets:block,y:block.y-8,duration:70,yoyo:true})
    const reward=this.level.reward
    if(!this.progress[reward]){
      const question=this.nextWorldRewardQuestion(this.level.id)
      const rewardLabel=this.level.rewardLabel||({syntaxFragment:'Syntax Fragment',loopRune:'Loop Rune',apiCompass:'API Compass'}[reward]||'World Reward')
      this.puzzleOpen=true;this.activeBlock=block;this.showChallenge(question.question,question.choices,question.correct,()=>{this.progress[reward]=true;this.recordChallenge(`${this.level.id}:reward`);this.toast(`Correct! ${rewardLabel} unlocked.`);this.playHeroSpecialAnimation('hero-collect')},{explanation:question.explanation})
    } else {
      this.progress.coins=(this.progress.coins||0)+1
      this.lives=Math.min(this.lifeLimit||MAX_LIVES,this.lives+1)
      saveProgress(this.progress)
      this.updateLivesHud()
      this.toast('A bonus byte!')
      this.playHeroSpecialAnimation('hero-collect')
    }
  }
  showChallenge(question,choices,correct,onWin,options={}){
    this.puzzleOpen=true;this.challengeFn=onWin;this.challengeWrongFn=options.onIncorrect||null
    this.challengeAdvanceOnIncorrect=options.advanceOnIncorrect===true
    this.challengeIncorrectContinueFn=options.onIncorrectContinue||null
    this.challengeQuestion=question
    this.challengeChoices=choices
    this.challengeCorrect=correct+1
    this.challengeExplanation=options.explanation||''
    this.challengeResolving=false
    this.challengePanel=this.add.rectangle(0,0,1,1,0x18232f,.86).setStrokeStyle(3,0xffdf83).setScrollFactor(0).setDepth(299)
    this.notice.setText(question).setDepth(300).setVisible(true)
    this.challengeInstruction=this.add.text(0,0,'Choose an answer (or press 1, 2, or 3)',{
      fontFamily:'monospace',fontSize:'11px',color:'#d8e7ef',align:'center',wordWrap:{width:640},
    }).setOrigin(.5).setScrollFactor(0).setDepth(300)
    this.challengeChoiceButtons=[]
    this.createChallengeChoiceButtons()
    this.layoutChallengeUI()
    this.physics.world.pause()
  }
  createChallengeChoiceButtons(){
    this.challengeChoiceButtons=this.challengeChoices.map((choice,index)=>{
      const button=this.add.text(0,0,`${index+1}. ${choice}`,{
        fontFamily:'monospace',fontSize:'14px',color:'#ffffff',backgroundColor:'#31566a',
        padding:{x:6,y:4},align:'center',wordWrap:{width:640},
      }).setOrigin(.5).setScrollFactor(0).setDepth(301).setInteractive({useHandCursor:true})
      button.on('pointerdown',()=>this.answer(index+1))
      return button
    })
  }
  showChallengeFeedback(isCorrect){
    this.challengeFeedbackOpen=true
    this.challengeResolving=true
    this.challengeAnswerCorrect=isCorrect
    this.challengeChoiceButtons.forEach(button=>button.destroy())
    this.challengeChoiceButtons=[]
    this.notice.setText(isCorrect?'Correct!':'Not quite.')
    this.challengeInstruction.setText(this.challengeExplanation||
      (isCorrect?'Press OK to continue.':'Press OK to try the question again.'))
    this.challengeOkButton=this.add.text(0,0,'OK',{
      fontFamily:'monospace',fontSize:'14px',fontStyle:'bold',color:'#ffffff',backgroundColor:'#397d55',
      padding:{x:12,y:6},align:'center',
    }).setOrigin(.5).setScrollFactor(0).setDepth(302).setInteractive({useHandCursor:true})
    this.challengeOkButton.on('pointerdown',()=>this.confirmChallengeFeedback())
    this.layoutChallengeUI()
  }
  confirmChallengeFeedback(){
    if(!this.puzzleOpen||!this.challengeFeedbackOpen)return
    this.challengeFeedbackOpen=false
    if(this.challengeAnswerCorrect){
      const fn=this.challengeFn
      this.puzzleOpen=false;this.challengeFn=null;this.challengeWrongFn=null
      this.challengeAdvanceOnIncorrect=false;this.challengeIncorrectContinueFn=null
      this.clearChallengeUI();this.physics.world.resume();this.notice.setVisible(false);fn?.()
      return
    }
    this.challengeOkButton?.destroy();this.challengeOkButton=null
    if(this.gameOver||this.heroDeathPending){
      this.puzzleOpen=false
      this.clearChallengeUI();this.notice.setVisible(false)
      return
    }
    if(this.challengeAdvanceOnIncorrect){
      const continueFn=this.challengeIncorrectContinueFn
      this.puzzleOpen=false;this.challengeFn=null;this.challengeWrongFn=null
      this.challengeAdvanceOnIncorrect=false;this.challengeIncorrectContinueFn=null
      this.clearChallengeUI();this.notice.setVisible(false);continueFn?.()
      return
    }
    this.challengeResolving=false
    this.notice.setText(this.challengeQuestion)
    this.challengeInstruction.setText('Choose an answer (or press 1, 2, or 3)')
    this.createChallengeChoiceButtons()
    this.layoutChallengeUI()
  }
  layoutChallengeUI(){
    if(!this.challengePanel?.active||!this.notice?.active||!this.challengeInstruction?.active||
      (!this.challengeChoiceButtons?.length&&!this.challengeOkButton?.active))return
    const width=this.scale.width,height=this.scale.height,cx=width/2,cy=height/2
    const canvas=this.game.canvas.getBoundingClientRect()
    const cssWidth=canvas.width||width
    const scaleFactor=Math.max(.25,cssWidth/width)
    const isMobile=cssWidth<640
    const panelWidth=isMobile
      ? Math.min(width-16,width*.92)
      : width*.48
    const panelPadding=Math.max(6,8/scaleFactor)
    const questionInstructionGap=Math.max(3,4/scaleFactor)
    const instructionButtonGap=Math.max(6,9/scaleFactor)
    const buttonGap=Math.max(4,8/scaleFactor)
    const noticePaddingX=Math.max(3,4/scaleFactor)
    const noticePaddingY=Math.max(2,3/scaleFactor)
    const buttonPaddingX=Math.max(6,8/scaleFactor)
    const buttonPaddingY=Math.max(4,6/scaleFactor)
    const hasChoices=this.challengeChoiceButtons.length>0
    const actionButtons=hasChoices?this.challengeChoiceButtons:[this.challengeOkButton]
    const buttonWidth=hasChoices
      ? (panelWidth-panelPadding*2-buttonGap*2)/3
      : Math.min(panelWidth-panelPadding*2,Math.max(120/scaleFactor,panelWidth*.28))
    let questionFontSize=Math.max(12,Math.min(34,14/scaleFactor))
    let instructionFontSize=Math.max(10,Math.min(27,11/scaleFactor))
    let buttonFontSize=Math.max(12,Math.min(34,14/scaleFactor))
    const minQuestionFontSize=Math.max(12,12/scaleFactor)
    const minInstructionFontSize=Math.max(10,10/scaleFactor)
    const minButtonFontSize=Math.max(12,12/scaleFactor)
    const maxPanelHeight=Math.min(height-140,height*.74)
    let buttonHeight=0
    let panelHeight=0
    let minimumButtonHeight=0

    // Fit unusually long questions, answers, and explanations above the gameplay action.
    let buttonContentHeights=[]
    for(let attempt=0;attempt<9;attempt++){
      this.notice.setFontSize(questionFontSize).setPadding(noticePaddingX,noticePaddingY,noticePaddingX,noticePaddingY)
        .setWordWrapWidth(Math.max(100,panelWidth-panelPadding*2))
      this.challengeInstruction.setFontSize(instructionFontSize)
        .setWordWrapWidth(Math.max(100,panelWidth-panelPadding*2))
      actionButtons.forEach(button=>button.setFontSize(buttonFontSize)
        .setPadding(buttonPaddingX,buttonPaddingY,buttonPaddingX,buttonPaddingY)
        .setWordWrapWidth(Math.max(60,buttonWidth-buttonPaddingX*2))
        .setAlign('center'))
      minimumButtonHeight=Math.max(isMobile?44/scaleFactor:34,30)
      // Phaser recalculates Text.height when its wrap width changes; use that
      // measured height so multi-line answers cannot be clipped by their buttons.
      buttonContentHeights=actionButtons.map(button=>Math.max(buttonFontSize*1.2,button.height-buttonPaddingY*2))
      buttonHeight=Math.max(minimumButtonHeight,...buttonContentHeights.map(contentHeight=>contentHeight+buttonPaddingY*2+4))
      panelHeight=this.notice.height+this.challengeInstruction.height+
        questionInstructionGap+instructionButtonGap+buttonHeight+panelPadding*2
      if(panelHeight<=maxPanelHeight)break
      const fixedSpace=questionInstructionGap+instructionButtonGap+panelPadding*2+minimumButtonHeight
      const fitScale=Math.max(.72,(maxPanelHeight-fixedSpace)/(panelHeight-fixedSpace))
      const nextQuestion=Math.max(minQuestionFontSize,questionFontSize*fitScale)
      const nextInstruction=Math.max(minInstructionFontSize,instructionFontSize*fitScale)
      const nextButton=Math.max(minButtonFontSize,buttonFontSize*fitScale)
      if(nextQuestion===questionFontSize&&nextInstruction===instructionFontSize&&nextButton===buttonFontSize)break
      questionFontSize=nextQuestion
      instructionFontSize=nextInstruction
      buttonFontSize=nextButton
    }
    panelHeight=Math.min(maxPanelHeight,panelHeight)
    const panelTop=Math.min(Math.max(124,height*.23),height-panelHeight-12)
    this.challengePanel.setPosition(cx,panelTop+panelHeight/2).setSize(panelWidth,panelHeight)
    const top=panelTop+panelPadding
    this.notice.setPosition(cx,top+this.notice.height/2)
    const instructionY=top+this.notice.height+questionInstructionGap+this.challengeInstruction.height/2
    this.challengeInstruction.setPosition(cx,instructionY)
    const buttonsY=top+this.notice.height+this.challengeInstruction.height+
      questionInstructionGap+instructionButtonGap+buttonHeight/2
    const rowWidth=hasChoices?buttonWidth*3+buttonGap*2:buttonWidth
    const firstX=cx-rowWidth/2+buttonWidth/2
    actionButtons.forEach((button,index)=>{
      const contentHeight=buttonContentHeights[index]||buttonFontSize*1.2
      const verticalPadding=buttonPaddingY+Math.max(0,(buttonHeight-(contentHeight+buttonPaddingY*2))/2)
      button.setPadding(buttonPaddingX,verticalPadding,buttonPaddingX,verticalPadding)
      button.setFixedSize(buttonWidth,buttonHeight)
      button.setPosition(firstX+index*(buttonWidth+buttonGap),buttonsY)
      if(button.input?.hitArea){button.input.hitArea.width=buttonWidth;button.input.hitArea.height=buttonHeight}
    })
  }
  clearChallengeUI(){
    this.challengeResolving=false
    this.challengeFeedbackOpen=false
    this.challengeAdvanceOnIncorrect=false
    this.challengeIncorrectContinueFn=null
    this.challengePanel?.destroy();this.challengePanel=null
    this.challengeInstruction?.destroy();this.challengeInstruction=null
    this.challengeOkButton?.destroy();this.challengeOkButton=null
    this.challengeChoiceButtons?.forEach(button=>button.destroy())
    this.challengeChoiceButtons=[]
    this.notice?.setFontSize('17px').setPadding(14,10,14,10).setWordWrapWidth(this.scale.width-24)
    this.scale.off('resize',this.layoutOwlbarkRetreatButton,this)
    this.owlbarkRetreatButton?.destroy();this.owlbarkRetreatButton=null
  }
  answer(n){
    if(!this.puzzleOpen||this.challengeResolving||this.challengeFeedbackOpen)return
    const right=this.challengeCorrect
    if(n===right){
      this.showChallengeFeedback(true)
    } else {
      const wrongFn=this.challengeWrongFn
      wrongFn?.()
      if(this.challengePanel?.active)this.showChallengeFeedback(false)
    }
  }
  updateLivesHud(){
    const limit=this.lifeLimit||MAX_LIVES
    if(this.livesHud?.active)this.livesHud.setText(`${'♥ '.repeat(this.lives)}${'♡ '.repeat(Math.max(0,limit-this.lives))}`)
  }
  recordChallenge(challengeId){
    if(!this.progress.completedChallenges.includes(challengeId))this.progress.completedChallenges.push(challengeId)
    saveProgress(this.progress)
  }
  defeatMonster(monster){
    if(!monster?.active||!monster.getData('alive'))return
    const index=monster.getData('monsterIndex')
    monster.setData('alive',false);monster.body.enable=false
    this.defeatedMonsters.add(index)
    if(this.level.id!=='village')this.progress.monsterProgress[this.level.id]=[...this.defeatedMonsters]
    this.recordChallenge(`${this.level.id}:monster:${index}`)
    if(this.level.id==='village') {
      this.playVillageMonsterAnimation(monster,'defeat',()=>monster.destroy())
    } else if(this.level.id==='peaks') {
      this.playPythonPeaksMonsterAnimation(monster,'defeat',()=>monster.destroy())
    } else if(this.level.id==='mosslight') {
      this.playMosslightMonsterAnimation(monster,'defeat',()=>monster.destroy())
    } else {
      this.tweens.add({targets:monster,alpha:0,scaleY:.2,duration:160,onComplete:()=>monster.destroy()})
    }
    this.player.body.setVelocityY(-240)
    this.playHeroSpecialAnimation('hero-victory')
  }
  loseLifeToMonster(monsterIndex){
    if(this.gameOver||this.heroDeathPending)return
    this.lives=Math.max(0,this.lives-1);this.updateLivesHud()
    console.info('[CodeQuest] Incorrect monster answer; life lost',{level:this.level.id,monsterIndex,lives:this.lives})
    if(this.level.id==='village') {
      const monster=this.enemies.getChildren().find(enemy=>enemy.getData('monsterIndex')===monsterIndex)
      if(monster?.getData('alive'))this.playVillageMonsterAnimation(monster,'hurt',()=>{
        if(monster.active&&monster.getData('alive'))this.playVillageMonsterAnimation(monster,'idle')
      })
    } else if(this.level.id==='peaks') {
      const monster=this.enemies.getChildren().find(enemy=>enemy.getData('monsterIndex')===monsterIndex)
      if(monster?.getData('alive'))this.playPythonPeaksMonsterAnimation(monster,'hurt',()=>{
        if(monster.active&&monster.getData('alive'))this.playPythonPeaksMonsterAnimation(monster,'idle')
      })
    } else if(this.level.id==='mosslight') {
      const monster=this.enemies.getChildren().find(enemy=>enemy.getData('monsterIndex')===monsterIndex)
      if(monster?.getData('alive'))this.playMosslightMonsterAnimation(monster,'hurt',()=>{
        if(monster.active&&monster.getData('alive'))this.playMosslightMonsterAnimation(monster,'idle')
      })
    }
    if(this.lives===0){
      this.heroDeathPending=true
      this.heroSpecialQueue=[]
      this.physics.world.pause()
      this.playHeroSpecialAnimation('hero-hurt',()=>this.playHeroSpecialAnimation('hero-death',()=>this.showGameOver()))
    } else this.playHeroSpecialAnimation('hero-hurt')
  }
  showGameOver(){
    this.gameOver=true;this.puzzleOpen=false;this.challengeFn=null;this.challengeWrongFn=null
    this.clearChallengeUI()
    this.physics.world.pause()
    const bossRetry=this.level?.id==='docks'&&this.docksBossPhase&&this.docksBossFightActive
    this.gameOverPanel=this.add.rectangle(0,0,500,bossRetry?220:190,0x18232f,.98).setStrokeStyle(4,0xff5264).setScrollFactor(0).setDepth(390)
    this.gameOverText=this.add.text(0,0,bossRetry?'BOSS FIGHT LOST\nThe Data Kraken is still waiting.\nRestart the fight with 5 hearts?':'GAME OVER\nAll lives lost. Restart this level?',{fontFamily:'monospace',fontSize:'18px',color:'#fff4c0',align:'center',lineSpacing:8}).setOrigin(.5).setScrollFactor(0).setDepth(391)
    this.restartButton=this.add.text(0,0,bossRetry?'RESTART BOSS FIGHT':'RESTART LEVEL',{fontFamily:'monospace',fontSize:'15px',color:'#ffffff',backgroundColor:'#36794c',padding:{x:16,y:10}}).setOrigin(.5).setScrollFactor(0).setDepth(392).setInteractive({useHandCursor:true})
    this.restartButton.on('pointerdown',()=>bossRetry?this.restartDataDocksBossFight():this.restartCurrentLevel())
    this.layoutGameOverUI();this.scale.on('resize',this.layoutGameOverUI,this)
    this.gameOverEnterHandler=()=>bossRetry?this.restartDataDocksBossFight():this.restartCurrentLevel()
    this.input.keyboard?.once('keydown-ENTER',this.gameOverEnterHandler)
  }
  layoutGameOverUI(){
    if(!this.gameOverPanel?.active)return
    const cx=this.scale.width/2,cy=this.scale.height/2
    const bossRetry=this.level?.id==='docks'&&this.docksBossPhase&&this.docksBossFightActive
    const panelHeight=bossRetry?220:190
    this.gameOverPanel.setPosition(cx,cy).setSize(Math.min(540,this.scale.width-24),panelHeight)
    this.gameOverText.setPosition(cx,cy-(bossRetry?32:24))
    this.restartButton.setPosition(cx,cy+(bossRetry?72:48))
  }
  restartCurrentLevel(){
    if(!this.gameOver)return
    if(this.level?.id==='docks'&&this.docksBossPhase&&this.docksBossFightActive){this.restartDataDocksBossFight();return}
    this.input.keyboard?.off('keydown-ENTER',this.gameOverEnterHandler)
    if(this.level.id!=='village'&&this.level.id!=='mosslight'){
      this.progress.monsterProgress[this.level.id]=[]
      saveProgress(this.progress)
    }
    this.scene.restart({mapNode:this.entryMapNode||this.level.mapNode||this.level.id})
  }
  allMonstersDefeated(){return this.defeatedMonsters.size===this.level.enemyXs.length}
  toast(text){this.notice.setText(text).setVisible(true);this.time.delayedCall(1700,()=>{if(!this.puzzleOpen)this.notice.setVisible(false)})}
  hurtPlayer(){
    this.player.body.reset(this.respawnX,this.respawnY??400)
    this.toast('Checkpoint reached. Keep going!')
  }
  handlePlayerFall(){
    if(this.fallDamageLocked||this.gameOver||this.heroDeathPending)return
    this.fallDamageLocked=true
    this.lives=Math.max(0,this.lives-1)
    this.updateLivesHud()
    if(this.lives===0){
      this.heroDeathPending=true
      this.heroSpecialQueue=[]
      this.physics.world.pause()
      this.playHeroSpecialAnimation('hero-hurt',()=>this.playHeroSpecialAnimation('hero-death',()=>this.showGameOver()))
      return
    }
    this.playHeroSpecialAnimation('hero-hurt')
    this.hurtPlayer()
  }
  finishLevel(){
    if(this.levelDone)return
    if(this.level.id==='village'&&this.progress.owlbarkDefeated&&!this.owlbarkDefeatAnimationComplete)return
    if(this.level.id==='docks'&&this.docksBossPhase&&!this.progress.docksBossDefeated){
      if(!this.exitBlockedMessageShown){
        this.exitBlockedMessageShown=true
        this.toast('Defeat the Data Kraken to open the final gate!')
      }
      return
    }
    if(!(this.level.id==='docks'&&this.docksBossPhase)&&!this.allMonstersDefeated()){
      if(!this.exitBlockedMessageShown){
        this.exitBlockedMessageShown=true
        this.toast('Defeat every monster before reaching the exit!')
      }
      return
    }
    if(!this.progress[this.level.reward]){
      const question=this.nextWorldRewardQuestion(this.level.id)
      this.showChallenge(question.question,question.choices,question.correct,()=>{
        this.progress[this.level.reward]=true
        this.recordChallenge(`${this.level.id}:reward`)
        this.finishLevel()
      },{explanation:question.explanation})
      return
    }

    if(this.level.id==='docks'&&!this.docksBossPhase){
      this.enterDocksBossArena()
      return
    }

    this.levelDone=true
    this.returningToMap=false
    this.progress.completedLevels=[...new Set([...this.progress.completedLevels,this.level.id])]
    this.progress.masteredLevels=[...new Set([...this.progress.masteredLevels,this.level.id])]
    this.progress.mapNode=this.entryMapNode || this.level.mapNode || this.level.id
    // Persist the pass and next map location before presenting the transition action.
    const persisted=saveProgress(this.progress)
    console.info('[CodeQuest trace] Passed level progress saved',{
      persisted,
      completedLevels:this.progress.completedLevels,
      mapNode:this.progress.mapNode,
    })
    if(!persisted)console.error('[CodeQuest trace] Completion saved in memory but localStorage persistence failed')
    this.physics.world.pause()

    this.playHeroSpecialAnimation('hero-victory',()=>this.showLevelCompletionUI())
  }
  showLevelCompletionUI(){
    this.completionPanel=this.add.rectangle(0,0,500,170,0x18232f,.98)
      .setStrokeStyle(4,0xffdf83).setScrollFactor(0).setDepth(290)
    this.notice.setText(`${this.level.name} MASTERED!\nEvery monster defeated. Your next route is unlocked.`)
      .setDepth(301).setVisible(true)
    this.returnButton=this.add.text(0,0,'RETURN TO WORLD MAP',{
      fontFamily:'monospace',fontSize:'15px',color:'#ffffff',
      backgroundColor:'#36794c',padding:{x:16,y:10},
    }).setOrigin(.5).setScrollFactor(0).setDepth(302)
      .setInteractive({useHandCursor:true})
    this.returnButton.on('pointerdown',(pointer)=>{
      console.info('[CodeQuest trace] Return button pointerdown detected', {
        inputEnabled: this.input.enabled,
        hitObject: pointer?.wasTouch ? 'touch' : 'pointer',
      })
      pointer.event?.preventDefault?.()
      this.returnToWorldMap()
    })
    this.layoutCompletionUI()
    this.scale.on('resize',this.layoutCompletionUI,this)
    this.input.keyboard?.once('keydown-ENTER',()=>this.returnToWorldMap())
  }
  
layoutCompletionUI(){
  if (!this.completionPanel?.active || !this.notice?.active || !this.returnButton?.active) return

  const width=this.scale.width
  const height=this.scale.height
  const cx=width/2
  const cy=height/2

  this.completionPanel.setPosition(cx,cy)
  this.completionPanel.setSize(Math.min(540,width-24),170)

  this.notice.setPosition(cx,cy-25)
  this.notice.setWordWrapWidth(Math.max(200,Math.min(470,width-48)))

  this.returnButton.setPosition(cx,cy+48)
}

  returnToWorldMap(){
    console.info('[CodeQuest trace] returnToWorldMap called', {
      levelDone: this.levelDone,
      returningToMap: this.returningToMap,
    })
    if(!this.levelDone||this.returningToMap){
      console.warn('[CodeQuest trace] Return blocked by completion guard')
      return
    }
    this.returningToMap=true
    // A completed run has ended. Keep the persistent challenge history and
    // mastery, but let a later replay spawn every monster again.
    if(this.level.id!=='village'&&this.level.id!=='mosslight'){
      this.progress.monsterProgress[this.level.id]=[]
      saveProgress(this.progress)
    }
    this.time.delayedCall(1200, () => {
  if (this.scene.isActive() && !this.scene.manager.isActive('WorldMapScene')) {
    console.error('[CodeQuest] Map transition did not complete. Allowing another attempt.')
    this.returningToMap = false
    this.returnButton?.setInteractive({ useHandCursor: true })
  }
})
    const manager=this.scene.manager
    const mapScene=manager.getScene('WorldMapScene')
    const mapState=mapScene ? {
      key:mapScene.sys.settings.key,
      status:mapScene.sys.settings.status,
      active:manager.isActive('WorldMapScene'),
      paused:manager.isPaused('WorldMapScene'),
      sleeping:manager.isSleeping('WorldMapScene'),
    } : null
    console.info('[CodeQuest trace] Resolved map scene before transition',mapState)
    if(!mapScene){
      console.error('[CodeQuest trace] WorldMapScene is not registered with this SceneManager')
      this.returningToMap=false
      return
    }

    // Completion and the destination were saved before this method is called.
    // Phaser must process stop/start at the next SceneManager update; doing these
    // operations synchronously inside pointer dispatch can re-enter scene creation
    // before the current frame has finished rendering.
    try {
      this.scene.start('WorldMapScene')
      console.info('[CodeQuest trace] Phaser queued WorldMapScene start; current frame will finish before shutdown')
    } catch(error) {
      console.error('[CodeQuest trace] Failed to queue WorldMapScene start', error)
      this.returningToMap=false
    }
  }
  nextMapNode(){return this.level.id==='village'?'peaks':this.level.id==='peaks'?'docks':this.level.id==='mosslight'?'cave':'docks'}
  update(_time,delta=0){
    this.updateMonsterShadows()
    if(this.level?.id==='peaks'&&(this.puzzleOpen||this.heroDeathPending||this.gameOver))this.pausePythonPeaksIcicleTimers(delta)
    if(this.level?.id==='mosslight'&&(this.puzzleOpen||this.heroDeathPending||this.gameOver))this.pauseMosslightHazardTimers(delta)
    if(this.gameOver)return
    if(this.puzzleOpen){
      if(this.challengeFeedbackOpen){
        if(Phaser.Input.Keyboard.JustDown(this.challengeConfirmKey)||Phaser.Input.Keyboard.JustDown(this.space))this.confirmChallengeFeedback()
      }else if(!this.heroDeathPending){
        for(let i=1;i<=3;i++)if(Phaser.Input.Keyboard.JustDown(this.keys[['one','two','three'][i-1]]))this.answer(i)
      }
      return
    }
    if(this.heroDeathPending)return
    if(this.docksBossIntroOpen)return
    if(this.levelDone)return
    if(this.level.id==='peaks'){
      this.updatePythonPeaksHazards(this.time.now)
      this.updatePythonPeaksSurfaceTraction()
    }
    if(this.level.id==='mosslight')this.updateMosslightHazards(this.time.now)
    const body=this.player.body
    const left=this.keys.left.isDown||this.keys.a.isDown||this.touch.left
    const right=this.keys.right.isDown||this.keys.d.isDown||this.touch.right
    if(left===right)body.setAccelerationX(0);else body.setAccelerationX((left?-1:1)*1500)
    if(body.velocity.x>260)body.setVelocityX(260);if(body.velocity.x< -260)body.setVelocityX(-260)
    const jump=Phaser.Input.Keyboard.JustDown(this.space)||Phaser.Input.Keyboard.JustDown(this.up)||this.touch.jump
    if(jump&&body.blocked.down)body.setVelocityY(-510)
    this.touch.jump=false
    this.updateOwlbark()
    if (!body.blocked.down) {
      this.playerWasAirborne = true
    } else if (this.playerWasAirborne) {
      this.playerWasAirborne = false
      if (!this.heroSpecialPlaying) {
        this.heroLanding = true
        this.playHeroAnimation('hero-land')
      }
    }
    if (!this.heroLanding && !this.heroSpecialPlaying) {
      const moving = Math.abs(body.velocity.x)
      if (body.velocity.y < 0) this.playHeroAnimation('hero-jump')
      else if (!body.blocked.down) this.playHeroAnimation('hero-fall')
      else if (moving > 180) this.playHeroAnimation('hero-run')
      else if (moving > 20) this.playHeroAnimation('hero-walk')
      else this.playHeroAnimation('hero-idle')
    }
    if(this.challenge?.active&&Phaser.Input.Keyboard.JustDown(this.eKey)&&Phaser.Math.Distance.Between(this.player.x,this.player.y,this.challenge.x,this.challenge.y)<100){const question=this.nextWorldRewardQuestion(this.level.id);this.showChallenge(question.question,question.choices,question.correct,()=>{this.progress[this.level.reward]=true;this.recordChallenge(`${this.level.id}:reward`);this.toast('Challenge solved! Reward unlocked.')},{explanation:question.explanation})}
    if(this.player.y>610){
      if(this.level.id==='village'||this.level.id==='peaks'||this.level.id==='mosslight')this.handlePlayerFall()
      else this.hurtPlayer()
    }
    if((this.level.id==='village'||this.level.id==='peaks'||this.level.id==='mosslight')&&this.fallDamageLocked&&body.blocked.down)this.fallDamageLocked=false
  }
  updateMonsterShadows(){
    if(this.level?.id!=='village')return
    for(const monster of this.enemies?.getChildren()||[]){
      const shadow=monster.getData('groundShadow')
      if(monster.active&&shadow?.active)shadow.setPosition(monster.x,monster.y+monster.displayHeight*(1-monster.originY)+1)
    }
    if(this.owlbark?.active&&this.owlbarkShadow?.active){
      this.owlbarkShadow.setPosition(this.owlbark.x,this.owlbark.y+this.owlbark.displayHeight*(1-this.owlbark.originY)+1)
    }
  }
}

class VillageScene extends PlatformScene { constructor(){super('VillageScene',0)} }
class PythonPeaksScene extends PlatformScene { constructor(){super('PythonPeaksScene',1)} }
class DataDocksScene extends PlatformScene { constructor(){super('DataDocksScene',2)} }
class MosslightScene extends PlatformScene { constructor(){super('MosslightScene',3)} }
class WorldMapScene extends Phaser.Scene {
  constructor() { super('WorldMapScene') }
  preload() {
    if (!this.textures.exists('world-map-overworld')) {
      this.load.image('world-map-overworld', '/assets/backgrounds/world-map-overworld.png')
    }
    for (const [key, file] of [
      ['hero-idle', 'hero-idle.png'],
      ['hero-walk', 'hero-walk.png'],
    ]) {
      if (!this.textures.exists(key)) {
        this.load.spritesheet(key, `/assets/characters/hero/${file}`, {
          frameWidth: 64,
          frameHeight: 64,
        })
      }
    }
  }
  createMapHeroAnimations() {
    for (const [key, texture, end, frameRate, repeat] of [
      ['map-hero-idle', 'hero-idle', 3, 8, -1],
      ['map-hero-walk', 'hero-walk', 7, 10, -1],
    ]) {
      if (this.anims.exists(key)) continue
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(texture, { start: 0, end }),
        frameRate,
        repeat,
      })
    }
  }
  create() {
    console.info('[CodeQuest trace] WorldMapScene.create entered')
    this.events.once('create',()=>console.info('[CodeQuest trace] WorldMapScene is active after create',{
      active:this.scene.isActive(),
      status:this.sys.settings.status,
    }))
    this.progress = loadProgress()
    this.createMapHeroAnimations()
    this.cameras.main.setBackgroundColor('#9bdcf0')
    this.input.keyboard?.addCapture(['UP','DOWN','LEFT','RIGHT','SPACE'])
    this.add.text(22,14,'CODEQUEST  •  BYTEWOOD WORLD MAP',{fontFamily:'monospace',fontSize:'18px',color:'#fff6ce',backgroundColor:'#294f3d',padding:{x:9,y:6}}).setScrollFactor(0).setDepth(100)

    // These route points are the single source for both navigation and road art.
    this.routeGraph={camp:['west'],west:['camp','fork'],fork:['west','village'],village:['fork','eastFork','north'],eastFork:['village','cave','hub'],cave:['eastFork','hub'],north:['village','peakGate'],peakGate:['north','summit'],summit:['peakGate','hub'],hub:['eastFork','cave','summit','bridge'],bridge:['hub','docks'],docks:['bridge']}
    this.routePoints={camp:{x:130,y:300},west:{x:230,y:300},fork:{x:300,y:250},village:{x:390,y:220},eastFork:{x:500,y:255},cave:{x:490,y:350},north:{x:390,y:170},peakGate:{x:380,y:120},summit:{x:470,y:72},hub:{x:595,y:250},bridge:{x:690,y:300},docks:{x:805,y:300}}
    this.nodeForRoute={camp:'camp',village:'village',cave:'cave',peaks:'peakGate',docks:'docks'}
    // Keep detailed world art in a separate helper so navigation data below stays untouched.
    const map = this.add.container(0,0)
    try{
      this.drawWorldMapScenery(map)
    }catch(error){
      console.error('[CodeQuest] World map scenery drawing failed; using safe fallback artwork.',error)
      map.removeAll(true)
      this.drawWorldMapFallbackScenery(map)
    }
    this.drawWorldMapRoutes(map)

    this.nodes=[
      {id:'camp',x:130,y:300,label:'Starting Camp',desc:'A safe place to begin your CodeQuest.',scene:null},
      {id:'village',levelId:'village',x:390,y:220,label:'Bytewood Village',desc:'Explore the village and solve the print() challenge.',scene:'VillageScene'},
      {id:'cave',levelId:'mosslight',x:490,y:350,label:'Mosslight Cache',desc:'Explore a Java OOP adventure beneath the forest.',scene:'MosslightScene'},
      {id:'peaks',levelId:'peaks',x:380,y:120,label:'Python Peaks',desc:'A mountain route opens after Bytewood Village.',scene:'PythonPeaksScene'},
      {id:'docks',levelId:'docks',x:805,y:300,label:'Data Docks',desc:'Cross the bridge after completing Python Peaks.',scene:'DataDocksScene'},
    ]
    this.nodeObjects=[]
    this.nodes.forEach((node,i)=>{
      const levelIndex=node.levelId==='village'?0:node.levelId==='peaks'?1:node.levelId==='docks'?2:node.levelId==='mosslight'?3:null
      const unlocked=levelIndex===null||isLevelUnlocked(this.progress,levelIndex)
      const done=Boolean(node.levelId&&isLevelMastered(this.progress,node.levelId))
      const color=done?0x6cda76:unlocked?0x439de0:0x58616a
      const marker=this.add.circle(node.x,node.y,done?18:16,color).setStrokeStyle(4,0xfff0ad).setDepth(5)
      if(unlocked)marker.setInteractive({useHandCursor:true}).on('pointerdown',()=>this.travelTo(node))
      this.add.text(node.x,node.y-6,done?'✓':String(i),{fontFamily:'monospace',fontSize:'13px',fontStyle:'bold',color:'#fff'}).setOrigin(.5).setDepth(6)
      this.nodeObjects.push({node,marker,unlocked})
    })
    const savedNode=this.nodes.find(node=>node.id===this.progress.mapNode)||this.nodes[0]
    this.makeMapHero(savedNode.x,savedNode.y)
    this.mapHero.x=savedNode.x;this.mapHero.y=savedNode.y;this.mapHero.setDepth(10)
    this.currentNode=savedNode
    this.preview=this.add.container(0,0).setScrollFactor(0).setDepth(200).setVisible(false)
    this.preview.add(this.add.rectangle(0,0,370,116,0x1d3442,.96).setStrokeStyle(3,0xffe08a))
    this.previewName=this.add.text(-169,-43,'',{fontFamily:'monospace',fontSize:'15px',color:'#fff4c0'});this.previewDesc=this.add.text(-169,-15,'',{fontFamily:'monospace',fontSize:'11px',color:'#fff',wordWrap:{width:330}})
    this.previewButton=this.add.text(92,28,'PLAY',{fontFamily:'monospace',fontSize:'13px',color:'#fff',backgroundColor:'#36794c',padding:{x:14,y:7}})
      .setInteractive({useHandCursor:true})
    this.preview.add([this.previewName,this.previewDesc,this.previewButton])
    this.onPlaySelected=()=>{
      const node=this.selectedNode
      const target=node?.scene
      console.info('[CodeQuest] PLAY clicked', {node:node?.id,target,inputEnabled:this.input.enabled})
      if(!node||!target){
        console.error('[CodeQuest] PLAY has no selected level scene', {node})
        return
      }
      try {
        this.scene.start(target,{fromMap:true,mapNode:node.id})
        console.info('[CodeQuest] Level scene start queued', {target})
      } catch(error) {
        console.error('[CodeQuest] Failed to start selected level', {target,error})
      }
    }
    this.previewButton.on('pointerdown',this.onPlaySelected)
    const help=this.add.text(18,0,'Tap a lit marker to travel. New routes open as you complete levels.',{fontFamily:'monospace',fontSize:'11px',color:'#fff',backgroundColor:'#294f3d',padding:{x:8,y:5}}).setScrollFactor(0).setDepth(100);this.help=help
    this.layoutMapHelp();this.scale.on('resize',this.layoutMapHelp,this)
    this.cameras.main.setBounds(0,0,960,540)
    this.onMapEnter=()=>{if(this.selectedNode?.scene)this.scene.start(this.selectedNode.scene,{fromMap:true})}
    this.input.keyboard?.on('keydown-ENTER',this.onMapEnter)
    this.events.once('shutdown',()=>{this.walkTween?.stop();this.tweens.killTweensOf(this.mapHero);this.input.keyboard?.off('keydown-ENTER',this.onMapEnter);this.scale.off('resize',this.layoutMapHelp,this)})
    console.info('[CodeQuest trace] World map scene populated',{
      displayObjects:this.children.length,
      mapObjects:map.list.length,
      levelMarkers:this.nodeObjects.length,
      playerPosition:{x:this.mapHero.x,y:this.mapHero.y,node:this.currentNode.id},
      inputEnabled:this.input.enabled,
      activeLevelMarkers:this.nodeObjects.filter(item=>item.unlocked).length,
    })
  }
  drawWorldMapScenery(map){
    const texture=this.textures.get('world-map-overworld')
    const scenery=this.add.image(0,0,'world-map-overworld').setOrigin(0,0)
    // Scale uniformly to the map width; the generated 16:9 artwork covers the
    // 960x540 view without stretching, and pixelArt keeps the downscale crisp.
    scenery.setScale(960/texture.getSourceImage().width)
    scenery.y=(540-scenery.displayHeight)/2
    map.add(scenery)
  }
  drawWorldMapRoutes(map){
    const roads=this.add.graphics()
    const edges=[]
    for(const [from,neighbors] of Object.entries(this.routeGraph)){
      for(const to of neighbors){
        if(from.localeCompare(to)>=0)continue
        const a=this.routePoints[from],b=this.routePoints[to]
        if(a&&b)edges.push([from,to,a,b])
      }
    }
    const strokeEdge=(a,b,width,color,alpha=1)=>{
      roads.lineStyle(width,color,alpha).beginPath().moveTo(a.x,a.y).lineTo(b.x,b.y).strokePath()
    }
    // Three aligned strokes create a continuous outlined dirt road. Drawing the
    // undirected graph once per edge keeps every branch joined at its junctions.
    for(const [, ,a,b] of edges){
      strokeEdge(a,b,28,0x392f2c)
      strokeEdge(a,b,22,0x765034)
      strokeEdge(a,b,16,0xb77b43)
      strokeEdge(a,b,3,0xd9a75f,.9)
      const distance=Phaser.Math.Distance.Between(a.x,a.y,b.x,b.y)
      const marks=Math.floor(distance/15)
      for(let i=1;i<marks;i++){
        const t=i/marks,x=Math.round(Phaser.Math.Linear(a.x,b.x,t)),y=Math.round(Phaser.Math.Linear(a.y,b.y,t))
        roads.fillStyle(i%2?0x93633b:0xd09a54,1).fillRect(x-2,y-2,5,3)
      }
    }
    // Junction pads close tiny antialiasing gaps between connected graph edges.
    for(const key of Object.keys(this.routeGraph)){
      const point=this.routePoints[key]
      if(!point)continue
      roads.fillStyle(0x392f2c,1).fillCircle(point.x,point.y,14)
      roads.fillStyle(0x765034,1).fillCircle(point.x,point.y,11)
      roads.fillStyle(0xb77b43,1).fillCircle(point.x,point.y,8)
      roads.fillStyle(0xd9a75f,.9).fillRect(point.x-4,point.y-2,8,2)
    }
    map.add(roads)
  }
  drawWorldMapFallbackScenery(map){
    const base=this.add.graphics()
    base.fillStyle(0x8ccce6,1).fillRect(0,0,960,150)
    base.fillStyle(0x75ad53,1).fillRect(0,150,960,390)
    base.fillStyle(0x324f69,1).fillTriangle(235,215,325,35,430,215).fillTriangle(350,215,440,24,535,215)
    base.fillStyle(0xeaf6ef,1).fillTriangle(294,116,325,54,356,116).fillTriangle(407,109,440,42,472,109)
    base.fillStyle(0x247f9d,1).fillRect(750,210,210,330)
    map.add(base)
  }
  makeMapHero(x,y){
    this.mapHero=this.add.container(x,y)
    this.heroShadow=this.add.ellipse(0,17,28,8,0x243c37,.42)
    this.mapHeroSprite=this.add.sprite(0,0,'hero-idle').setOrigin(.5,.5).setScale(.58)
    this.mapHero.add([this.heroShadow,this.mapHeroSprite])
    this.mapHeroSprite.play('map-hero-idle')
  }
  travelTo(node){
    const entry=this.nodeObjects.find(o=>o.node===node);if(!entry?.unlocked||this.travelling)return
    this.travelling=true;this.selectedNode=node;this.preview.setVisible(false)
    const startRouteKey = this.nodeForRoute[this.currentNode.id] || this.currentNode.id
const destinationRouteKey = this.nodeForRoute[node.id] || node.id
const route = this.findRoute(startRouteKey, destinationRouteKey)
    if(route.length===1){this.travelling=false;this.progress.mapNode=node.id;saveProgress(this.progress);this.showPreview(node);return}
    const sequence=[];let from={x:this.mapHero.x,y:this.mapHero.y};for(const key of route.slice(1)){const target=this.routePoints[key];sequence.push({targets:this.mapHero,x:target.x,y:target.y,duration:Math.max(220,Phaser.Math.Distance.Between(from.x,from.y,target.x,target.y)*3.2),ease:'Linear'});from=target}
    this.mapHeroSprite.play('map-hero-walk')
    this.tweens.chain({targets:this.mapHero,tweens:sequence,onComplete:()=>{this.mapHeroSprite.play('map-hero-idle');this.travelling=false;this.currentNode=node;this.progress.mapNode=node.id;saveProgress(this.progress);this.selectedNode=node;this.showPreview(node)}})
  }
  findRoute(start,goal){
    const queue=[[start]],visited=new Set([start])
    while(queue.length){const route=queue.shift(),at=route[route.length-1];if(at===goal)return route;for(const next of this.routeGraph[at]||[]){if(!visited.has(next)){visited.add(next);queue.push([...route,next])}}}
    return [start]
  }
  showPreview(node){this.previewName.setText(node.label);this.previewDesc.setText(node.desc);this.previewButton.setVisible(Boolean(node.scene));const viewW=this.scale.width,viewH=this.scale.height;const sx=viewW/960,sy=viewH/540;this.preview.setScale(Math.min(sx,sy));this.preview.setPosition(Math.min(viewW-190,Math.max(190,node.x*sx)),Math.max(115,Math.min(viewH-85,node.y*sy-75))).setVisible(true)}
  layoutMapHelp(){this.help?.setPosition(16,this.scale.height-36)}
  update(_t,_delta){}
}

class LevelSelectScene extends Phaser.Scene {
  constructor(){super('LevelSelectScene')}
  create(){
    this.scene.start('WorldMapScene')
  }
}

new Phaser.Game({type:Phaser.AUTO,width:960,height:540,parent:'app',pixelArt:true,backgroundColor:'#1d2833',physics:{default:'arcade',arcade:{gravity:{y:1100},debug:false}},scene:[LevelSelectScene,WorldMapScene,VillageScene,PythonPeaksScene,DataDocksScene,MosslightScene],scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},render:{antialias:false,roundPixels:true}})
