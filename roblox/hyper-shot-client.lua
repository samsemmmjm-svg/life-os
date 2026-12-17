--!nocheck
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local player = Players.LocalPlayer
local cam = Workspace.CurrentCamera
local kickEvent = ReplicatedStorage:WaitForChild("HyperShotKick")

local gui = Instance.new("ScreenGui")
gui.Name = "HyperShotHUD"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 40
gui.Parent = player:WaitForChild("PlayerGui")

local goalsLabel = Instance.new("TextLabel")
goalsLabel.AnchorPoint = Vector2.new(0, 0)
goalsLabel.Position = UDim2.new(0, 24, 0, 28)
goalsLabel.Size = UDim2.new(0, 300, 0, 48)
goalsLabel.BackgroundTransparency = 1
goalsLabel.Font = Enum.Font.GothamBlack
goalsLabel.TextScaled = true
goalsLabel.TextXAlignment = Enum.TextXAlignment.Left
goalsLabel.TextColor3 = Color3.fromRGB(255, 226, 150)
goalsLabel.TextStrokeTransparency = 0.5
goalsLabel.Text = "GOALS 0"
goalsLabel.Parent = gui

local hint = Instance.new("TextLabel")
hint.AnchorPoint = Vector2.new(0.5, 0)
hint.Position = UDim2.new(0.5, 0, 0, 28)
hint.Size = UDim2.new(0, 640, 0, 34)
hint.BackgroundTransparency = 1
hint.Font = Enum.Font.GothamMedium
hint.TextScaled = true
hint.TextColor3 = Color3.fromRGB(200, 232, 255)
hint.TextTransparency = 0.15
hint.Text = "look at a goal, then press KICK"
hint.Parent = gui

local kickButton = Instance.new("TextButton")
kickButton.AnchorPoint = Vector2.new(0.5, 1)
kickButton.Position = UDim2.new(0.5, 0, 1, -36)
kickButton.Size = UDim2.new(0, 280, 0, 90)
kickButton.BackgroundColor3 = Color3.fromRGB(255, 176, 40)
kickButton.BackgroundTransparency = 0.1
kickButton.BorderSizePixel = 0
kickButton.Font = Enum.Font.GothamBlack
kickButton.TextScaled = true
kickButton.TextColor3 = Color3.fromRGB(28, 20, 6)
kickButton.Text = "KICK"
kickButton.AutoButtonColor = true
kickButton.Parent = gui

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 18)
corner.Parent = kickButton

local function flashHint(text)
	hint.Text = text
	hint.TextColor3 = Color3.fromRGB(255, 130, 110)
	task.delay(1.1, function()
		hint.Text = "look at a goal, then press KICK"
		hint.TextColor3 = Color3.fromRGB(200, 232, 255)
	end)
end

local params = RaycastParams.new()
local ok = pcall(function()
	params.FilterType = Enum.RaycastFilterType.Exclude
end)
if not ok then
	pcall(function()
		params.FilterType = Enum.RaycastFilterType.Blacklist
	end)
end

local cooldown = false

local function kick()
	if cooldown then
		return
	end
	cooldown = true
	task.delay(0.6, function()
		cooldown = false
	end)
	params.FilterDescendantsInstances = { player.Character }
	local result = Workspace:Raycast(cam.CFrame.Position, cam.CFrame.LookVector * 400, params)
	if result and result.Instance and string.match(result.Instance.Name, "^Net_%d+$") then
		kickEvent:FireServer(result.Instance.Name, result.Position)
	else
		flashHint("MISS — aim at a goal")
	end
end

kickButton.Activated:Connect(kick)

local ls = player:WaitForChild("leaderstats")
local goals = ls:WaitForChild("Goals")
local function refresh()
	goalsLabel.Text = "GOALS " .. tostring(goals.Value)
	if goals.Value > 0 then
		hint.Text = "keep going — every goal counts"
		hint.TextColor3 = Color3.fromRGB(150, 240, 190)
	end
end
goals.Changed:Connect(refresh)
refresh()
