--!nocheck
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local player = Players.LocalPlayer

local gui = Instance.new("ScreenGui")
gui.Name = "TowerHUD"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 30
gui.Parent = player:WaitForChild("PlayerGui")

local stageLabel = Instance.new("TextLabel")
stageLabel.AnchorPoint = Vector2.new(0, 0)
stageLabel.Position = UDim2.new(0, 24, 0, 64)
stageLabel.Size = UDim2.new(0, 320, 0, 52)
stageLabel.BackgroundTransparency = 1
stageLabel.Font = Enum.Font.GothamBlack
stageLabel.TextScaled = true
stageLabel.TextXAlignment = Enum.TextXAlignment.Left
stageLabel.TextColor3 = Color3.fromRGB(255, 226, 150)
stageLabel.TextStrokeTransparency = 0.55
stageLabel.Text = "FLOOR 0 / 12"
stageLabel.Parent = gui

local timeLabel = Instance.new("TextLabel")
timeLabel.AnchorPoint = Vector2.new(0, 0)
timeLabel.Position = UDim2.new(0, 24, 0, 112)
timeLabel.Size = UDim2.new(0, 220, 0, 32)
timeLabel.BackgroundTransparency = 1
timeLabel.Font = Enum.Font.GothamMedium
timeLabel.TextScaled = true
timeLabel.TextXAlignment = Enum.TextXAlignment.Left
timeLabel.TextColor3 = Color3.fromRGB(200, 220, 255)
timeLabel.TextTransparency = 0.25
timeLabel.Text = "0:00"
timeLabel.Parent = gui

local startTime = os.clock()

RunService.RenderStepped:Connect(function()
	local ls = player:FindFirstChild("leaderstats")
	local stage = ls and ls:FindFirstChild("Stage")
	local value = stage and stage.Value or 0
	stageLabel.Text = string.format("FLOOR %d / 12", value)
	local elapsed = math.floor(os.clock() - startTime)
	local mins = math.floor(elapsed / 60)
	local secs = elapsed % 60
	timeLabel.Text = string.format("%d:%02d", mins, secs)
end)
