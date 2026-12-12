// Each distractor has its own explanation so shuffling never changes the feedback.
export const QUESTIONS = {
  'village:monster:0': {
    prompt: 'What does this Python code do?',
    snippet: 'print("Hello")',
    answer: 'Displays Hello',
    wrong: {
      'Creates a variable named Hello':
        'A variable needs a name and an assignment. print() displays a value.',
      'Displays "Hello" with the quotes':
        'The quotes mark where the string starts and ends. They are not part of its value.',
    },
  },
  'village:monster:1': {
    prompt: 'What number appears on the screen?',
    snippet: 'print(3 + 4)',
    answer: '7',
    wrong: {
      34: 'These are numbers, so + adds them. Quoted strings would join together.',
      '3 + 4': 'Python works out the sum before print() displays it.',
    },
  },
  'village:monster:2': {
    prompt: 'What does the second line display?',
    snippet: 'hero = "Kai"\nprint("Hi", hero)',
    answer: 'Hi Kai',
    wrong: {
      'Hi hero': 'Without quotes, hero refers to the value stored in that variable.',
      HiKai: 'By default, print() puts a space between values separated by commas.',
    },
  },
  'village:monster:3': {
    prompt: 'What number does the last line print?',
    snippet: 'coins = 5\ncoins = coins + 2\nprint(coins * 2)',
    answer: '14',
    wrong: {
      7: 'The second line stores 7. The last line doubles that value before printing.',
      10: 'The second line updates coins before the multiplication happens.',
    },
  },
  'village:bonus': {
    prompt: 'What happens when both values are strings?',
    snippet: 'print("3" + "4")',
    answer: '34',
    wrong: {
      7: 'Both values have quotes. Python joins these strings instead of adding numbers.',
      '3 4':
        'Joining strings with + puts them directly together. There is no space inside either string.',
    },
  },
  'village:final': {
    prompt: 'Start with 8 coins, spend 3, then print the balance.',
    lines: ['coins = 8', 'coins = coins - 3', 'print(coins)'],
    hint: 'Give coins its starting value before subtracting. Print only after the purchase.',
  },

  'peaks:monster:0': {
    prompt: 'How many times will Go appear?',
    snippet: 'for step in range(4):\n    print("Go")',
    answer: '4',
    wrong: {
      1: 'The indented line runs once for each value in range(4).',
      5: 'range(4) starts at 0 and stops before 4. Count the values 0, 1, 2 and 3.',
    },
  },
  'peaks:monster:1': {
    prompt: 'Which numbers appear, in order?',
    snippet: 'for i in range(3):\n    print(i)',
    answer: '0, 1, 2',
    wrong: {
      '1, 2, 3': 'With one argument, range starts counting at 0.',
      '0, 1, 2, 3': 'The stop value is excluded. The loop ends before i reaches 3.',
    },
  },
  'peaks:monster:2': {
    prompt: 'Which numbers does this loop print?',
    snippet: 'for i in range(2, 8, 2):\n    print(i)',
    answer: '2, 4, 6',
    wrong: {
      '2, 4, 6, 8': 'The stop value 8 is excluded even if the step lands on it.',
      '2, 3, 4, 5, 6, 7': 'The third argument tells range to advance by 2 each time.',
    },
  },
  'peaks:monster:3': {
    prompt: 'What is the total after the loop?',
    snippet: 'total = 0\nfor i in range(1, 4):\n    total += i\nprint(total)',
    answer: '6',
    wrong: {
      3: 'The last value of i is 3. += adds each value to the running total.',
      10: 'range(1, 4) stops before 4. Add only 1, 2 and 3.',
    },
  },
  'peaks:bonus': {
    prompt: 'How many times does Done appear?',
    snippet: 'for i in range(3):\n    print(i)\nprint("Done")',
    answer: 'Once',
    wrong: {
      'Three times': 'Only the indented line repeats. The final print runs after the loop.',
      Never: 'Leaving the loop resumes execution at the first unindented line.',
    },
  },
  'peaks:final': {
    prompt: 'Set steps to 3, then print 1, 2 and 3 on separate lines.',
    lines: ['steps = 3', 'for i in range(steps):', '    print(i + 1)'],
    hint: 'Define steps before using it in range. The indented print belongs inside the loop.',
  },

  'docks:monster:0': {
    prompt: 'A weather API returned this dictionary. Which key holds the wind speed?',
    snippet: 'data = {"wind": 12, "rain": 0}',
    answer: '"wind"',
    wrong: {
      12: '12 is a value. Look to the left of its colon for the key.',
      '"rain"': 'The rain key gives the rainfall. Look for the key paired with 12.',
    },
  },
  'docks:monster:1': {
    prompt: 'Which expression reads the temperature?',
    snippet: 'data = {"temp": 21, "unit": "C"}',
    answer: 'data["temp"]',
    wrong: {
      'data[21]': 'Dictionary lookup uses a key. Here 21 is the value you want to retrieve.',
      'data["unit"]': 'The unit key returns "C". Look up the key paired with the number.',
    },
  },
  'docks:monster:2': {
    prompt: 'What is printed if the API leaves out the rain field?',
    snippet: 'data = {"wind": 12}\nprint(data.get("rain", 0))',
    answer: '0',
    wrong: {
      12: 'The lookup asks for rain. It ignores the wind value.',
      'An error': 'get() lets you supply a fallback value for a missing key.',
    },
  },
  'docks:monster:3': {
    prompt: 'How do you read the temperature from this nested response?',
    snippet: 'data = {"now": {"temp": 18}}',
    answer: 'data["now"]["temp"]',
    wrong: {
      'data["temp"]': 'The outer dictionary has only one key, "now". Open that dictionary first.',
      'data["temp"]["now"]': 'Read from the outer key to the inner key. "temp" lives inside "now".',
    },
  },
  'docks:bonus': {
    prompt: 'What will this weather report display?',
    snippet: 'data = {"temp": 0}\nprint(data.get("temp", 20))',
    answer: '0',
    wrong: {
      20: 'The fallback is used only for a missing key. A temperature of zero is a real reading.',
      temp: 'get() returns the value associated with the key, not the key itself.',
    },
  },
  'docks:final': {
    prompt: 'Load the weather data, read the wind speed, then print it.',
    lines: ['data = {"wind": 12}', 'speed = data["wind"]', 'print(speed)'],
    hint: 'Create the dictionary before reading its wind field. Assign speed before printing it.',
  },

  cave: {
    prompt: 'Crack the cave lock. What code do these two strings form?',
    snippet: 'left = "10"\nright = "01"\nprint(left + right)',
    answer: '1001',
    wrong: {
      11: 'These digits are in quotes. The lock joins both strings and keeps every digit.',
      '0110': 'The left string comes first. Follow the order of the two names in print().',
    },
  },
}
