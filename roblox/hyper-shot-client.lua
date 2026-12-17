--!nocheck
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local player = Players.LocalPlayer
local cam = Workspace.CurrentCamera
local kickEvent = ReplicatedStorage:WaitForChild("HyperShotKick")
local store = ReplicatedStorage

local gui = Instance.new("ScreenGui")
gui.Name = "HyperShotHUD"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 40
gui.Parent = player:WaitForChild("PlayerGui")

local goalsLabel = Instance.new("TextLabel")
goalsLabel.AnchorPoint = Vector2.new(0, 0)
goalsLabel.Position = UDim2.new(0, 24, 0, 24)
goalsLabel.Size = UDim2.new(0, 320, 0, 44)
goalsLabel.BackgroundTransparency = 1
goalsLabel.Font = Enum.Font.GothamBlack
goalsLabel.TextScaled = true
goalsLabel.TextXAlignment = Enum.TextXAlignment.Left
goalsLabel.TextColor3 = Color3.fromRGB(255, 226, 150)
goalsLabel.TextStrokeTransparency = 0.5
goalsLabel.Text = "GOALS 0"
goalsLabel.Parent = gui

local aliveLabel = Instance.new("TextLabel")
aliveLabel.AnchorPoint = Vector2.new(0, 0)
aliveLabel.Position = UDim2.new(0, 24, 0, 70)
aliveLabel.Size = UDim2.new(0, 320, 0, 30)
aliveLabel.BackgroundTransparency = 1
aliveLabel.Font = Enum.Font.GothamMedium
aliveLabel.TextScaled = true
aliveLabel.TextXAlignment = Enum.TextXAlignment.Left
aliveLabel.TextColor3 = Color3.fromRGB(190, 220, 255)
aliveLabel.TextTransparency = 0.2
aliveLabel.Text = "ALIVE 0"
aliveLabel.Parent = gui

local status = Instance.new("TextLabel")
status.AnchorPoint = Vector2.new(0.5, 0)
status.Position = UDim2.new(0.5, 0, 0, 60)
status.Size = UDim2.new(0, 760, 0, 46)
status.BackgroundTransparency = 1
status.Font = Enum.Font.GothamBlack
status.TextScaled = true
status.TextColor3 = Color3.fromRGB(255, 245, 220)
status.TextStrokeTransparency = 0.4
status.Text = "HYPER SHOT"
status.Parent = gui

local hint = Instance.new("TextLabel")
hint.AnchorPoint = Vector2.new(0.5, 0)
hint.Position = UDim2.new(0.5, 0, 0, 112)
hint.Size = UDim2.new(0, 700, 0, 30)
hint.BackgroundTransparency = 1
hint.Font = Enum.Font.GothamMedium
hint.TextScaled = true
hint.TextColor3 = Color3.fromRGB(200, 232, 255)
hint.TextTransparency = 0.15
hint.Text = "aim at an enemy net, then press KICK"
hint.Parent = gui

local kickButton = Instance.new("TextButton")
kickButton.AnchorPoint = Vector2.new(0.5, 1)
kickButton.Position = UDim2.new(0.5, 0, 1, -34)
kickButton.Size = UDim2.new(0, 280, 0, 92)
kickButton.BackgroundColor3 = Color3.fromRGB(255, 176, 40)
kickButton.BackgroundTransparency = 0.1
kickButton.BorderSizePixel = 0
kickButton.Font = Enum.Font.GothamBlack
kickButton.TextScaled = true
kickButton.TextColor3 = Color3.fromRGB(28, 20, 6)
kickButton.Text = "KICK"
kickButton.Parent = gui

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 18)
corner.Parent = kickButton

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
	local role = player:GetAttribute("HS_Role")
	local current = store:GetAttribute("HS_State")
	if role ~= "defender" and role ~= "spectator" then
		return
	end
	if current ~= "playing" and current ~= "practice" then
		return
	end
	cooldown = true
	task.delay(0.55, function()
		cooldown = false
	end)
	params.FilterDescendantsInstances = { player.Character }
	local result = Workspace:Raycast(cam.CFrame.Position, cam.CFrame.LookVector * 400, params)
	if result and result.Instance and string.match(result.Instance.Name, "^Net_%d+$") then
		kickEvent:FireServer(result.Instance.Name, result.Position)
	else
		hint.Text = "MISS — aim at a net"
		task.delay(1, function()
			hint.Text = "aim at an enemy net, then press KICK"
		end)
	end
end

kickButton.Activated:Connect(kick)

local ls = player:WaitForChild("leaderstats")
local goals = ls:WaitForChild("Goals")

player.CharacterAdded:Connect(function()
	task.wait(0.4)
	cam = Workspace.CurrentCamera
end)

local function refresh()
	goalsLabel.Text = "GOALS " .. tostring(goals.Value)
	local alive = store:GetAttribute("HS_AliveCount") or 0
	aliveLabel.Text = "ALIVE " .. tostring(alive)
	local message = store:GetAttribute("HS_Message") or "HYPER SHOT"
	local current = store:GetAttribute("HS_State") or "practice"
	local role = player:GetAttribute("HS_Role")
	if current == "practice" then
		status.Text = "PRACTICE"
		aliveLabel.TextColor3 = Color3.fromRGB(190, 220, 255)
	elseif current == "playing" and role ~= "defender" then
		status.Text = "ELIMINATED — next round soon"
		aliveLabel.TextColor3 = Color3.fromRGB(255, 150, 140)
	else
		status.Text = message
		aliveLabel.TextColor3 = Color3.fromRGB(255, 226, 150)
	end
	if current == "playing" or current == "practice" then
		kickButton.BackgroundTransparency = 0.1
	else
		kickButton.BackgroundTransparency = 0.55
	end
end

task.spawn(function()
	while true do
		refresh()
		task.wait(0.2)
	end
end)
